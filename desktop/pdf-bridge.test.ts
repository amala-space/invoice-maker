import { request as httpRequest } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createNativePdfBridge,
	DESKTOP_PDF_OPTIONS,
	documentPrintUrl,
	quotePrintUrl
} from './pdf-bridge';

const startedBridges: Array<{ stop(): void }> = [];
afterEach(() => {
	for (const bridge of startedBridges.splice(0)) bridge.stop();
});

function quoteRequest(quoteId: string) {
	return new Request('http://127.0.0.1/quote', {
		method: 'POST',
		headers: { authorization: 'Bearer private-token' },
		body: JSON.stringify({ quoteId })
	});
}

describe('quotePrintUrl', () => {
	it('only constructs a quote print URL under the assigned loopback origin', () => {
		expect(quotePrintUrl('http://127.0.0.1:4567', 'quote-123')).toBe(
			'http://127.0.0.1:4567/quotes/quote-123/print'
		);
		expect(() => quotePrintUrl('https://example.com', 'quote-123')).toThrow('loopback');
		expect(() => quotePrintUrl('http://127.0.0.1:4567', '../settings')).toThrow('quote id');
	});
});

describe('documentPrintUrl', () => {
	it('maps each document kind to its own canonical print route', () => {
		expect(documentPrintUrl('http://127.0.0.1:4567', 'invoice', 'invoice-123')).toBe(
			'http://127.0.0.1:4567/invoices/invoice-123/print'
		);
		expect(documentPrintUrl('http://127.0.0.1:4567', 'quote', 'quote-123')).toBe(
			'http://127.0.0.1:4567/quotes/quote-123/print'
		);
		expect(() => documentPrintUrl('http://127.0.0.1:4567', 'invoice', '../settings')).toThrow('invoice id');
	});
});

describe('native PDF bridge', () => {
	it('renders an internally verified invoice in the hidden window', async () => {
		const printToPDF = vi.fn().mockResolvedValue(Buffer.from('%PDF-invoice'));
		let finishLoad: (() => void) | undefined;
		const loadURL = vi.fn().mockResolvedValue(undefined);
		const createWindow = vi.fn(() => ({
			loadURL,
			isDestroyed: () => false,
			destroy: vi.fn(),
			webContents: {
				on: vi.fn(),
				once: vi.fn((_event: string, listener: () => void) => {
					finishLoad = listener;
				}),
				setWindowOpenHandler: vi.fn(),
				printToPDF
			}
		}));
		const fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ printPath: '/invoices/invoice-123/print' }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			})
		);
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567',
			token: 'private-token',
			fetch,
			createWindow
		});

		const rendering = bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST',
			headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' },
			body: JSON.stringify({ invoiceId: 'invoice-123' })
		}), '127.0.0.1');
		await vi.waitFor(() => expect(loadURL).toHaveBeenCalledOnce());
		finishLoad?.();
		const response = await rendering;

		expect(response.status).toBe(200);
		expect(Buffer.from(await response.arrayBuffer())).toEqual(Buffer.from('%PDF-invoice'));
		expect(fetch.mock.calls[0][1]).toMatchObject({ body: JSON.stringify({ invoiceId: 'invoice-123' }) });
		expect(loadURL).toHaveBeenCalledWith('http://127.0.0.1:4567/invoices/invoice-123/print');
	});

	it('rejects payloads that name no document or both at once', async () => {
		const createWindow = vi.fn();
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567',
			token: 'private-token',
			fetch: vi.fn(),
			createWindow
		});
		const send = (body: unknown) =>
			bridge.handle(new Request('http://127.0.0.1:8765/quote', {
				method: 'POST',
				headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' },
				body: JSON.stringify(body)
			}), '127.0.0.1');

		expect((await send({})).status).toBe(400);
		expect((await send({ quoteId: 'quote-123', invoiceId: 'invoice-123' })).status).toBe(400);
		expect((await send({ invoiceId: '../settings' })).status).toBe(400);
		expect(createWindow).not.toHaveBeenCalled();
	});

	it('renders an internally verified quote in a hidden hardened Electron window', async () => {
		const printToPDF = vi.fn().mockResolvedValue(Buffer.from('%PDF-native'));
		let finishLoad: (() => void) | undefined;
		const once = vi.fn((_event: string, listener: () => void) => {
			finishLoad = listener;
		});
		const on = vi.fn();
		const loadURL = vi.fn().mockResolvedValue(undefined);
		const createWindow = vi.fn(() => ({
			loadURL,
			isDestroyed: () => false,
			destroy: vi.fn(),
			webContents: {
				on,
				once,
				setWindowOpenHandler: vi.fn(),
				printToPDF
			}
		}));
		const fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ printPath: '/quotes/quote-123/print' }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			})
		);
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567',
			token: 'private-token',
			fetch,
			createWindow
		});

		const rendering = bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST',
			headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' },
			body: JSON.stringify({ quoteId: 'quote-123' })
		}), '127.0.0.1');
		await vi.waitFor(() => expect(loadURL).toHaveBeenCalledOnce());
		expect(printToPDF).not.toHaveBeenCalled();
		finishLoad?.();
		const response = await rendering;

		expect(response.status).toBe(200);
		expect(Buffer.from(await response.arrayBuffer())).toEqual(Buffer.from('%PDF-native'));
		expect(fetch).toHaveBeenCalledWith(
			'http://127.0.0.1:4567/api/internal/pdf',
			expect.objectContaining({
				method: 'POST',
				headers: expect.objectContaining({ authorization: 'Bearer private-token' })
			})
		);
		expect(createWindow).toHaveBeenCalledWith(expect.objectContaining({
			show: false,
			webPreferences: expect.objectContaining({ contextIsolation: true, nodeIntegration: false, sandbox: true })
		}));
		expect(loadURL).toHaveBeenCalledWith('http://127.0.0.1:4567/quotes/quote-123/print');
		expect(printToPDF).toHaveBeenCalledWith(DESKTOP_PDF_OPTIONS);
		const navigation = on.mock.calls.find(([event]) => event === 'will-navigate')?.[1];
		const wrongQuote = { preventDefault: vi.fn() };
		const selectedQuote = { preventDefault: vi.fn() };
		navigation(wrongQuote, 'http://127.0.0.1:4567/quotes/other-quote/print');
		navigation(selectedQuote, 'http://127.0.0.1:4567/quotes/quote-123/print');
		expect(wrongQuote.preventDefault).toHaveBeenCalledOnce();
		expect(selectedQuote.preventDefault).not.toHaveBeenCalled();
	});

	it('rejects requests without the private token or from a non-loopback peer before opening a window', async () => {
		const createWindow = vi.fn();
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', fetch: vi.fn(), createWindow
		});

		const missingToken = await bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST', body: JSON.stringify({ quoteId: 'quote-123' })
		}), '127.0.0.1');
		const remotePeer = await bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST', headers: { authorization: 'Bearer private-token' }, body: JSON.stringify({ quoteId: 'quote-123' })
		}), '10.0.0.2');
		const nonAsciiToken = await bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST', headers: { authorization: `Bearer é${'a'.repeat(12)}` }, body: JSON.stringify({ quoteId: 'quote-123' })
		}), '127.0.0.1');

		expect(missingToken.status).toBe(403);
		expect(remotePeer.status).toBe(403);
		expect(nonAsciiToken.status).toBe(403);
		expect(createWindow).not.toHaveBeenCalled();
	});

	it('reuses its hidden window and destroys it during shutdown', async () => {
		const destroy = vi.fn();
		const printToPDF = vi.fn().mockResolvedValue(Buffer.from('%PDF-native'));
		const createWindow = vi.fn(() => ({
			loadURL: vi.fn().mockResolvedValue(undefined), isDestroyed: () => false, destroy,
			webContents: { on: vi.fn(), once: vi.fn((_event: string, listener: () => void) => listener()), setWindowOpenHandler: vi.fn(), printToPDF }
		}));
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', createWindow,
			fetch: vi.fn().mockImplementation(() => new Response(JSON.stringify({ printPath: '/quotes/quote-123/print' })))
		});
		const request = () => new Request('http://127.0.0.1/quote', {
			method: 'POST', headers: { authorization: 'Bearer private-token' }, body: JSON.stringify({ quoteId: 'quote-123' })
		});

		await bridge.handle(request(), '127.0.0.1');
		await bridge.handle(request(), '127.0.0.1');
		bridge.stop();

		expect(createWindow).toHaveBeenCalledOnce();
		expect(printToPDF).toHaveBeenCalledTimes(2);
		expect(destroy).toHaveBeenCalledOnce();
	});

	it('serializes concurrent quote renders so each response belongs to its own print navigation', async () => {
		let loadedUrl = '';
		const loadListeners: Array<() => void> = [];
		const loadURL = vi.fn(async (url: string) => {
			loadedUrl = url;
			queueMicrotask(() => loadListeners.shift()?.());
		});
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token',
			fetch: vi.fn((_, init) => {
				const quoteId = JSON.parse(String(init?.body)).quoteId;
				return Promise.resolve(new Response(JSON.stringify({ printPath: `/quotes/${quoteId}/print` })));
			}),
			createWindow: vi.fn(() => ({
				loadURL, isDestroyed: () => false, destroy: vi.fn(),
				webContents: {
					on: vi.fn(), once: vi.fn((_event: string, listener: () => void) => loadListeners.push(listener)),
					setWindowOpenHandler: vi.fn(), printToPDF: vi.fn(() => Promise.resolve(Buffer.from(`%PDF-${loadedUrl}`)))
				}
			}))
		});

		const [first, second] = await Promise.all([
			bridge.handle(quoteRequest('quote-one'), '127.0.0.1'),
			bridge.handle(quoteRequest('quote-two'), '127.0.0.1')
		]);

		expect(loadURL.mock.calls.map(([url]) => url)).toEqual([
			'http://127.0.0.1:4567/quotes/quote-one/print',
			'http://127.0.0.1:4567/quotes/quote-two/print'
		]);
		expect(Buffer.from(await first.arrayBuffer()).toString()).toContain('quote-one');
		expect(Buffer.from(await second.arrayBuffer()).toString()).toContain('quote-two');
	});

	it('responds to unauthorized and oversized listener requests before parsing unbounded bodies', async () => {
		const fetch = vi.fn();
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', fetch, createWindow: vi.fn()
		});
		startedBridges.push(bridge);
		const origin = await bridge.start();

		const unauthorized = await new Promise<number>((resolve, reject) => {
			const request = httpRequest(`${origin}/quote`, {
				method: 'POST', headers: { 'content-length': '1048576' }
			});
			request.once('response', (response) => resolve(response.statusCode ?? 0));
			request.once('error', reject);
			request.write('x');
		});
		expect(unauthorized).toBe(403);

		const nonAsciiToken = await new Promise<number>((resolve, reject) => {
			const request = httpRequest(`${origin}/quote`, {
				method: 'POST', headers: { authorization: `Bearer é${'a'.repeat(12)}`, 'content-type': 'application/json' }
			});
			request.once('response', (response) => resolve(response.statusCode ?? 0));
			request.once('error', reject);
			request.end('{}');
		});
		expect(nonAsciiToken).toBe(403);

		const oversized = await new Promise<number>((resolve, reject) => {
			const request = httpRequest(`${origin}/quote`, {
				method: 'POST', headers: {
					authorization: 'Bearer private-token', 'content-length': '2048', 'content-type': 'application/json'
				}
			});
			request.once('response', (response) => resolve(response.statusCode ?? 0));
			request.once('error', reject);
			request.end(Buffer.alloc(2048));
		});
		expect(oversized).toBe(413);

		const chunkedOversized = await new Promise<number>((resolve, reject) => {
			const request = httpRequest(`${origin}/quote`, {
				method: 'POST', headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' }
			});
			request.once('response', (response) => resolve(response.statusCode ?? 0));
			request.once('error', reject);
			request.write(Buffer.alloc(768));
			request.end(Buffer.alloc(768));
		});
		expect(chunkedOversized).toBe(413);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('returns a 5xx and resets the hidden window after load or print failures', async () => {
		const destroy = vi.fn();
		const createWindow = vi
			.fn()
			.mockReturnValueOnce({
				loadURL: vi.fn().mockRejectedValue(new Error('load failed private-token')), isDestroyed: () => false, destroy,
				webContents: { on: vi.fn(), once: vi.fn(), setWindowOpenHandler: vi.fn(), printToPDF: vi.fn() }
			})
			.mockReturnValueOnce({
				loadURL: vi.fn().mockResolvedValue(undefined), isDestroyed: () => false, destroy,
				webContents: {
					on: vi.fn(), once: vi.fn((_event: string, listener: () => void) => queueMicrotask(listener)),
					setWindowOpenHandler: vi.fn(), printToPDF: vi.fn().mockRejectedValue(new Error('print failed private-token'))
				}
			})
			.mockReturnValueOnce({
				loadURL: vi.fn().mockResolvedValue(undefined), isDestroyed: () => false, destroy,
				webContents: {
					on: vi.fn(), once: vi.fn((_event: string, listener: () => void) => queueMicrotask(listener)),
					setWindowOpenHandler: vi.fn(), printToPDF: vi.fn().mockResolvedValue(Buffer.from('%PDF-retry'))
				}
			});
		const reportError = vi.fn();
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', createWindow, reportError,
			fetch: vi.fn(() => Promise.resolve(new Response(JSON.stringify({ printPath: '/quotes/quote-123/print' }))))
		});

		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBeGreaterThanOrEqual(500);
		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBeGreaterThanOrEqual(500);
		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBe(200);
		expect(createWindow).toHaveBeenCalledTimes(3);
		expect(destroy).toHaveBeenCalledTimes(2);
		expect(reportError.mock.calls.flat().join(' ')).not.toContain('private-token');
	});

	it('times out a stalled print-page load and destroys the stalled hidden window', async () => {
		const destroy = vi.fn();
		const createWindow = vi.fn(() => ({
			loadURL: vi.fn(() => new Promise<void>(() => undefined)), isDestroyed: () => false, destroy,
			webContents: { on: vi.fn(), once: vi.fn(), setWindowOpenHandler: vi.fn(), printToPDF: vi.fn() }
		}));
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', createWindow, timeoutMs: 1,
			fetch: vi.fn(() => Promise.resolve(new Response(JSON.stringify({ printPath: '/quotes/quote-123/print' }))))
		});

		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBe(504);
		expect(createWindow).toHaveBeenCalledOnce();
		expect(destroy).toHaveBeenCalledOnce();
	});

	it('aborts a stalled internal validation request at its timeout', async () => {
		let signal: AbortSignal | undefined;
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', timeoutMs: 1, createWindow: vi.fn(),
			fetch: vi.fn((_, init) => {
				signal = init?.signal as AbortSignal;
				return new Promise<Response>(() => undefined);
			})
		});

		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBe(504);
		expect(signal?.aborted).toBe(true);
	});

	it('times out a validation body that never completes', async () => {
		let signal: AbortSignal | undefined;
		const bridge = createNativePdfBridge({
			origin: 'http://127.0.0.1:4567', token: 'private-token', timeoutMs: 1, createWindow: vi.fn(),
			fetch: vi.fn((_, init) => {
				signal = init?.signal as AbortSignal;
				return Promise.resolve({ ok: true, status: 200, json: () => new Promise(() => undefined) } as Response);
			})
		});

		expect((await bridge.handle(quoteRequest('quote-123'), '127.0.0.1')).status).toBe(504);
		expect(signal?.aborted).toBe(true);
	});
});
