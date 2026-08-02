import { randomUUID } from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import type { DesktopServerInput, PdfBridgeToken, PdfBridgeTokenGenerator, WaitForServerOptions } from './types';

export type {
	DesktopServerInput,
	PdfBridgeToken,
	PdfBridgeTokenGenerator,
	WaitForServerOptions
} from './types';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * Returns the directory used for application data in the active runtime.
 * `userDataPath` is Electron's already app-specific user-data directory.
 * `repositoryRoot` is injectable to keep development behavior deterministic.
 */
export function dataDirectory(
	userDataPath: string,
	isPackaged: boolean,
	repositoryRoot = process.cwd()
): string {
	return isPackaged
		? path.join(userDataPath, 'data')
		: path.join(repositoryRoot, 'data');
}

/** Returns child-process environment overrides without modifying process.env. */
export function serverEnvironment({
	dataDir,
	host,
	port,
	pdfToken
}: DesktopServerInput): Record<string, string> {
	if (host !== '127.0.0.1') {
		throw new Error('Desktop server host must be 127.0.0.1');
	}

	return {
		INVOICE_MAKER_DATA_DIR: dataDir,
		DATA_DIR: dataDir,
		HOST: host,
		PORT: String(port),
		ORIGIN: `http://${host}:${port}`,
		INVOICEOS_PDF_TOKEN: pdfToken
	};
}

/** Creates a fresh, cryptographically strong token for one desktop launch. */
export function generatePdfBridgeToken(
	generateUuid: PdfBridgeTokenGenerator = randomUUID
): PdfBridgeToken {
	return generateUuid();
}

/**
 * Asks the OS for a currently available TCP port on the loopback interface,
 * then closes the probe before returning it for the server to use.
 */
export function reserveLoopbackPort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = net.createServer();

		server.once('error', reject);
		server.listen({ host: '127.0.0.1', port: 0 }, () => {
			const address = server.address();
			if (!address || typeof address === 'string') {
				server.close(() => reject(new Error('Could not determine reserved loopback port')));
				return;
			}

			server.close((error) => {
				if (error) {
					reject(error);
					return;
				}

				resolve(address.port);
			});
		});
	});
}

/** Waits for a local HTTP server to report a successful response. */
export async function waitForServer(
	origin: string,
	{
		timeoutMs = 10_000,
		intervalMs = 100,
		fetch = (url) => globalThis.fetch(url),
		sleep = (milliseconds) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)),
		now = Date.now
	}: WaitForServerOptions = {}
): Promise<void> {
	const parsedOrigin = new URL(origin);
	if (parsedOrigin.protocol !== 'http:' || !LOOPBACK_HOSTS.has(parsedOrigin.hostname)) {
		throw new Error(`Server readiness checks require a loopback HTTP origin, received ${origin}`);
	}
	if (!Number.isFinite(timeoutMs) || timeoutMs < 0 || !Number.isFinite(intervalMs) || intervalMs <= 0) {
		throw new Error('Server readiness timeout and interval must be valid positive durations');
	}

	const deadline = now() + timeoutMs;
	while (now() < deadline) {
		try {
			if ((await fetch(origin)).ok) return;
		} catch {
			// The server can reject connections while it is still starting.
		}

		const remaining = deadline - now();
		if (remaining <= 0) break;
		await sleep(Math.min(intervalMs, remaining));
	}

	throw new Error(`Timed out waiting for server at ${origin} after ${timeoutMs}ms`);
}
