import { timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export const DESKTOP_PDF_OPTIONS = {
	pageSize: 'A4',
	printBackground: true,
	marginsType: 1,
	preferCSSPageSize: true
} as const;

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const DOCUMENT_ID = /^[A-Za-z0-9_-]+$/;
const QUOTE_ID = DOCUMENT_ID;
/** The only two print routes the hidden renderer may ever be pointed at. */
const DOCUMENT_ROUTES = { quote: 'quotes', invoice: 'invoices' } as const;
type DocumentKind = keyof typeof DOCUMENT_ROUTES;
const MAX_REQUEST_BODY_BYTES = 1_024;
const DEFAULT_OPERATION_TIMEOUT_MS = 30_000;

class BridgeTimeoutError extends Error {}
class PayloadTooLargeError extends Error {}

interface NativePdfWindow {
	loadURL(url: string): Promise<void>;
	isDestroyed(): boolean;
	destroy(): void;
	webContents: {
		on(event: 'will-navigate', listener: (event: { preventDefault(): void }, url: string) => void): void;
		once(event: 'did-finish-load', listener: () => void): void;
		setWindowOpenHandler(listener: () => { action: 'deny' }): void;
		printToPDF(options: typeof DESKTOP_PDF_OPTIONS): Promise<Buffer>;
	};
}

export interface NativePdfBridgeDependencies {
	origin: string;
	token: string;
	fetch?: typeof globalThis.fetch;
	createWindow(options: {
		show: false;
		webPreferences: {
			contextIsolation: true;
			nodeIntegration: false;
			sandbox: true;
			webSecurity: true;
		};
	}): NativePdfWindow;
	createServer?: typeof createServer;
	timeoutMs?: number;
	reportError?(message: string): void;
}

export interface NativePdfBridge {
	start(): Promise<string>;
	stop(): void;
	handle(request: Request, remoteAddress: string | undefined): Promise<Response>;
}

function isLoopbackOrigin(origin: string): boolean {
	try {
		const url = new URL(origin);
		return url.protocol === 'http:' && url.hostname === '127.0.0.1';
	} catch {
		return false;
	}
}

function tokensMatch(actual: string | null, expected: string): boolean {
	if (!actual) return false;
	const actualBytes = Buffer.from(actual, 'utf8');
	const expectedBytes = Buffer.from(expected, 'utf8');
	if (actualBytes.byteLength !== expectedBytes.byteLength) return false;
	return timingSafeEqual(actualBytes, expectedBytes);
}

function hasToken(request: Request, token: string): boolean {
	const header = request.headers.get('authorization');
	return tokensMatch(header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null, token);
}

function hasAuthorizationHeader(header: string | string[] | undefined, token: string): boolean {
	return tokensMatch(typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null, token);
}

function isLoopbackPeer(remoteAddress: string | undefined): boolean {
	return Boolean(remoteAddress && LOOPBACK_ADDRESSES.has(remoteAddress));
}

/** Constructs the only print navigations permitted to the hidden PDF renderer. */
export function documentPrintUrl(origin: string, kind: DocumentKind, documentId: string): string {
	if (!isLoopbackOrigin(origin)) throw new Error('PDF bridge origin must be loopback');
	if (!DOCUMENT_ROUTES[kind]) throw new Error('Invalid document kind');
	if (!DOCUMENT_ID.test(documentId)) throw new Error(`Invalid ${kind} id`);
	return new URL(`/${DOCUMENT_ROUTES[kind]}/${encodeURIComponent(documentId)}/print`, origin).toString();
}

export function quotePrintUrl(origin: string, quoteId: string): string {
	return documentPrintUrl(origin, 'quote', quoteId);
}

function hiddenWindowOptions() {
	return {
		show: false as const,
		webPreferences: {
			contextIsolation: true as const,
			nodeIntegration: false as const,
			sandbox: true as const,
			webSecurity: true as const
		}
	};
}

async function readIncomingRequest(request: IncomingMessage): Promise<Buffer> {
	const chunks: Buffer[] = [];
	let length = 0;
	for await (const chunk of request) {
		const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		length += value.byteLength;
		if (length > MAX_REQUEST_BODY_BYTES) throw new PayloadTooLargeError();
		chunks.push(value);
	}
	return Buffer.concat(chunks);
}

async function toResponse(request: IncomingMessage, remoteAddress: string | undefined, handle: NativePdfBridge['handle']): Promise<Response> {
	const body = await readIncomingRequest(request);
	return handle(
		new Request('http://127.0.0.1/quote', {
			method: request.method,
			headers: request.headers as HeadersInit,
			body: body.byteLength ? new Uint8Array(body) : undefined
		}),
		remoteAddress
	);
}

async function writeResponse(response: ServerResponse, result: Response): Promise<void> {
	const headers = Object.fromEntries(result.headers.entries());
	response.writeHead(result.status, headers);
	response.end(Buffer.from(await result.arrayBuffer()));
}

function hasOversizedContentLength(request: IncomingMessage): boolean {
	const header = request.headers['content-length'];
	if (typeof header !== 'string') return false;
	const length = Number(header);
	return !Number.isSafeInteger(length) || length > MAX_REQUEST_BODY_BYTES;
}

function rejectIncomingRequest(request: IncomingMessage, response: ServerResponse, status: number): void {
	request.on('error', () => undefined);
	response.once('finish', () => request.destroy());
	response.writeHead(status).end();
}

function sanitizedMessage(error: unknown, token: string): string {
	const message = error instanceof Error ? error.message : String(error);
	return message.replaceAll(token, '[redacted]').slice(0, 500);
}

function withTimeout<T>(
	operation: Promise<T>,
	timeoutMs: number,
	label: string,
	onTimeout?: () => void
): Promise<T> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			onTimeout?.();
			reject(new BridgeTimeoutError(`Timed out while ${label}`));
		}, timeoutMs);
		operation.then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				clearTimeout(timer);
				reject(error);
			}
		);
	});
}

/**
 * Runs a private loopback server for the adapter-node process. Every request is
 * authenticated and then revalidated by SvelteKit before Electron loads its
 * canonical quote print route. Neither input URLs nor paths are accepted.
 */
export function createNativePdfBridge(dependencies: NativePdfBridgeDependencies): NativePdfBridge {
	if (!isLoopbackOrigin(dependencies.origin)) throw new Error('PDF bridge origin must be loopback');
	const fetcher = dependencies.fetch ?? globalThis.fetch;
	const timeoutMs = dependencies.timeoutMs ?? DEFAULT_OPERATION_TIMEOUT_MS;
	let window: NativePdfWindow | undefined;
	let server: Server | undefined;
	let activePrintUrl: string | undefined;
	let printQueue = Promise.resolve();

	function resetWindow(): void {
		if (window && !window.isDestroyed()) window.destroy();
		window = undefined;
		activePrintUrl = undefined;
	}

	async function serializePrint<T>(operation: () => Promise<T>): Promise<T> {
		const preceding = printQueue;
		let release: () => void = () => undefined;
		printQueue = new Promise<void>((resolve) => {
			release = resolve;
		});
		await preceding;
		try {
			return await operation();
		} finally {
			release();
		}
	}

	function getWindow(): NativePdfWindow {
		if (window && !window.isDestroyed()) return window;
		window = dependencies.createWindow(hiddenWindowOptions());
		window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
		window.webContents.on('will-navigate', (event, targetUrl) => {
			if (targetUrl !== activePrintUrl) event.preventDefault();
		});
		return window;
	}

	function renderFailure(error: unknown): Response {
		dependencies.reportError?.(sanitizedMessage(error, dependencies.token));
		resetWindow();
		return new Response(null, { status: error instanceof BridgeTimeoutError ? 504 : 502 });
	}

	async function renderDocument(kind: DocumentKind, documentId: string): Promise<Response> {
		try {
			const controller = new AbortController();
			const validation = await withTimeout(
				Promise.resolve(fetcher(`${dependencies.origin}/api/internal/pdf`, {
					method: 'POST',
					headers: {
						authorization: `Bearer ${dependencies.token}`,
						'content-type': 'application/json'
					},
					body: JSON.stringify(kind === 'quote' ? { quoteId: documentId } : { invoiceId: documentId }),
					signal: controller.signal
				})),
				timeoutMs,
				`validating a ${kind} PDF`,
				() => controller.abort()
			);
			if (!validation.ok) return new Response(null, { status: validation.status >= 500 ? 502 : 403 });
			const { printPath } = (await withTimeout(
				validation.json() as Promise<{ printPath?: unknown }>,
				timeoutMs,
				`reading ${kind} PDF validation`,
				() => controller.abort()
			)) as { printPath?: unknown };
			const expectedUrl = documentPrintUrl(dependencies.origin, kind, documentId);
			if (typeof printPath !== 'string' || new URL(printPath, dependencies.origin).toString() !== expectedUrl) {
				return new Response(null, { status: 502 });
			}

			return await serializePrint(async () => {
				try {
					const hiddenWindow = getWindow();
					const loaded = new Promise<void>((resolve) => hiddenWindow.webContents.once('did-finish-load', resolve));
					activePrintUrl = expectedUrl;
					await withTimeout(hiddenWindow.loadURL(expectedUrl), timeoutMs, `loading a ${kind} PDF`);
					await withTimeout(loaded, timeoutMs, `waiting for a ${kind} PDF page`);
					const pdf = await withTimeout(
						hiddenWindow.webContents.printToPDF(DESKTOP_PDF_OPTIONS),
						timeoutMs,
						`printing a ${kind} PDF`
					);
					return new Response(new Uint8Array(pdf), {
						status: 200,
						headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' }
					});
				} catch (error) {
					return renderFailure(error);
				}
			});
		} catch (error) {
			return renderFailure(error);
		}
	}

	async function handle(request: Request, remoteAddress: string | undefined): Promise<Response> {
		if (!isLoopbackPeer(remoteAddress) || !hasToken(request, dependencies.token)) {
			return new Response(null, { status: 403 });
		}
		if (request.method !== 'POST') return new Response(null, { status: 405 });
		let payload: { quoteId?: unknown; invoiceId?: unknown };
		try {
			payload = (await request.json()) as { quoteId?: unknown; invoiceId?: unknown };
		} catch {
			return new Response(null, { status: 400 });
		}
		// Exactly one document id, matching the id shape the app generates.
		const kind: DocumentKind | undefined =
			typeof payload.quoteId === 'string' && payload.invoiceId === undefined
				? 'quote'
				: typeof payload.invoiceId === 'string' && payload.quoteId === undefined
					? 'invoice'
					: undefined;
		if (!kind) return new Response(null, { status: 400 });
		const documentId = (kind === 'quote' ? payload.quoteId : payload.invoiceId) as string;
		if (!DOCUMENT_ID.test(documentId)) return new Response(null, { status: 400 });
		return renderDocument(kind, documentId);
	}

	async function start(): Promise<string> {
		if (server) {
			const address = server.address();
			if (!address || typeof address === 'string') throw new Error('PDF bridge lost its loopback address');
			return `http://127.0.0.1:${address.port}`;
		}
		const create = dependencies.createServer ?? createServer;
		server = create((request, response) => {
			if (!isLoopbackPeer(request.socket.remoteAddress) || request.method !== 'POST' || !hasAuthorizationHeader(request.headers.authorization, dependencies.token)) {
				rejectIncomingRequest(request, response, request.method === 'POST' ? 403 : 405);
				return;
			}
			if (hasOversizedContentLength(request)) {
				rejectIncomingRequest(request, response, 413);
				return;
			}
			void toResponse(request, request.socket.remoteAddress, handle)
				.then((result) => writeResponse(response, result))
				.catch((error: unknown) => {
					if (error instanceof PayloadTooLargeError) rejectIncomingRequest(request, response, 413);
					else response.writeHead(500).end();
				});
		});
		server.listen({ host: '127.0.0.1', port: 0 });
		await once(server, 'listening');
		const address = server.address();
		if (!address || typeof address === 'string') throw new Error('PDF bridge did not bind to a TCP port');
		return `http://127.0.0.1:${address.port}`;
	}

	function stop(): void {
		if (server) {
			server.close();
			server = undefined;
		}
		resetWindow();
	}

	return { start, stop, handle };
}
