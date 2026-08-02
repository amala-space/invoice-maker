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
			const environment = {
				...process.env,
				...serverEnvironment({
					dataDir,
					host: '127.0.0.1',
					port,
					pdfToken: (dependencies.generateToken ?? generatePdfBridgeToken)()
				}),
				ELECTRON_RUN_AS_NODE: '1'
			};
			const serverEntry = path.join(dependencies.appPath, 'build', 'index.js');
			child = dependencies.spawn(dependencies.electronExecutable, [serverEntry], {
				env: environment,
				stdio: 'pipe'
			});

			try {
				await dependencies.waitForServer(`${origin}/`);
			} catch (error) {
				stop();
				const detail = error instanceof Error ? error.message : String(error);
				throw new Error(`Could not start the local InvoiceOS server: ${detail}`);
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
	}

	return { start, stop, getOrigin: () => origin };
}
