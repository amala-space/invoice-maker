import path from 'node:path';
import {
	dataDirectory,
	generatePdfBridgeToken,
	serverEnvironment,
	type PdfBridgeToken,
	type WaitForServerOptions
} from './runtime.js';

export interface ChildProcessLike {
	killed: boolean;
	kill(signal: NodeJS.Signals): boolean | void;
	once?(event: 'error', listener: (error: Error) => void): unknown;
	once?(event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
	stderr?: {
		on(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
	};
}

export interface DesktopWindowLike {
	loadURL(url: string): Promise<void> | void;
}

interface SpawnOptions {
	env: NodeJS.ProcessEnv;
	stdio: 'pipe';
}

export interface DesktopHostDependencies {
	userDataPath: string;
	appPath: string;
	isPackaged: boolean;
	electronExecutable: string;
	preloadPath: string;
	reservePort(): Promise<number>;
	waitForServer(origin: string, options?: WaitForServerOptions): Promise<void>;
	mkdir(directory: string, options: { recursive: true }): void;
	spawn(command: string, args: string[], options: SpawnOptions): ChildProcessLike;
	createWindow(options: ReturnType<typeof desktopWindowOptions>): DesktopWindowLike;
	generateToken?(): PdfBridgeToken;
	/** Starts Electron's private loopback PDF renderer before the server needs it. */
	startPdfBridge?(input: { origin: string; token: PdfBridgeToken }): Promise<string>;
	stopPdfBridge?(): void;
	/** The local server died while the app was in use; every further click would fail. */
	onServerExit?(): void;
}

export interface DesktopHost {
	start(): Promise<void>;
	stop(): void;
	getOrigin(): string | undefined;
}

/** BrowserWindow settings shared by production startup and unit tests. */
export function desktopWindowOptions(preloadPath: string) {
	return {
		width: 1280,
		height: 860,
		show: false,
		webPreferences: {
			preload: preloadPath,
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			webSecurity: true
		}
	} as const;
}

/** Accept navigation only within the one local origin assigned to this launch. */
export function isAllowedLoopbackNavigation(targetUrl: string, origin: string): boolean {
	try {
		return new URL(targetUrl).origin === origin;
	} catch {
		return false;
	}
}

function sanitizeDiagnostic(value: string, token: PdfBridgeToken): string {
	return value.replaceAll(token, '[redacted]').slice(-2_000);
}

function startupError(detail: string, stderr: string, token: PdfBridgeToken): Error {
	const suffix = stderr ? `: ${sanitizeDiagnostic(stderr, token)}` : '';
	return new Error(
		`Could not start the local InvoiceOS server: ${sanitizeDiagnostic(detail, token)}${suffix}`
	);
}

export function createDesktopHost(dependencies: DesktopHostDependencies): DesktopHost {
	let child: ChildProcessLike | undefined;
	let origin: string | undefined;
	let startPromise: Promise<void> | undefined;

	async function start(): Promise<void> {
		if (startPromise) return startPromise;

		startPromise = (async () => {
			const dataDir = dataDirectory(
				dependencies.userDataPath,
				dependencies.isPackaged,
				dependencies.appPath
			);
			dependencies.mkdir(dataDir, { recursive: true });

			const port = await dependencies.reservePort();
			origin = `http://127.0.0.1:${port}`;
			const pdfToken = (dependencies.generateToken ?? generatePdfBridgeToken)();
			const pdfBridgeUrl = dependencies.startPdfBridge
				? await dependencies.startPdfBridge({ origin, token: pdfToken })
				: undefined;
			const environment = {
				...process.env,
				...serverEnvironment({
					dataDir,
					host: '127.0.0.1',
					port,
					pdfToken
				}),
				...(pdfBridgeUrl ? { INVOICEOS_PDF_BRIDGE_URL: pdfBridgeUrl } : {}),
				ELECTRON_RUN_AS_NODE: '1'
			};
			const serverEntry = path.join(dependencies.appPath, 'build', 'index.js');
			child = dependencies.spawn(dependencies.electronExecutable, [serverEntry], {
				env: environment,
				stdio: 'pipe'
			});
			const spawned = child;
			let stderr = '';
			child.stderr?.on('data', (chunk) => {
				stderr = `${stderr}${chunk.toString()}`.slice(-2_000);
			});
			let waitingForReadiness = true;
			const childStartupFailure = new Promise<never>((_resolve, reject) => {
				child?.once?.('error', (error) => {
					if (waitingForReadiness) reject(startupError(error.message, stderr, pdfToken));
				});
				child?.once?.('exit', (code, signal) => {
					if (waitingForReadiness && code !== null) {
						reject(startupError(`exited before readiness with exit code ${code}`, stderr, pdfToken));
					} else if (waitingForReadiness && signal) {
						reject(startupError(`exited before readiness from signal ${signal}`, stderr, pdfToken));
					} else if (!waitingForReadiness && child === spawned) {
						// stop() clears `child` first, so a deliberate shutdown never lands here.
						dependencies.onServerExit?.();
					}
				});
			});

			try {
				await Promise.race([dependencies.waitForServer(`${origin}/`), childStartupFailure]);
				waitingForReadiness = false;
			} catch (error) {
				waitingForReadiness = false;
				stop();
				const detail = error instanceof Error ? error.message : String(error);
				if (detail.startsWith('Could not start the local InvoiceOS server:')) throw error;
				throw startupError(detail, stderr, pdfToken);
			}

			try {
				const window = dependencies.createWindow(desktopWindowOptions(dependencies.preloadPath));
				await window.loadURL(origin);
			} catch (error) {
				stop();
				throw error;
			}
		})();

		try {
			await startPromise;
		} catch (error) {
			startPromise = undefined;
			throw error;
		}
	}

	function stop(): void {
		if (child && !child.killed) child.kill('SIGTERM');
		child = undefined;
		dependencies.stopPdfBridge?.();
	}

	return { start, stop, getOrigin: () => origin };
}
