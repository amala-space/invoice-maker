import { describe, expect, it, vi } from 'vitest';
import {
	createNativePdfBridge,
	DESKTOP_PDF_OPTIONS,
	quotePrintUrl
} from './pdf-bridge';

describe('quotePrintUrl', () => {
	it('only constructs a quote print URL under the assigned loopback origin', () => {
		expect(quotePrintUrl('http://127.0.0.1:4567', 'quote-123')).toBe(
			'http://127.0.0.1:4567/quotes/quote-123/print'
		);
		expect(() => quotePrintUrl('https://example.com', 'quote-123')).toThrow('loopback');
		expect(() => quotePrintUrl('http://127.0.0.1:4567', '../settings')).toThrow('quote id');
	});
});

describe('native PDF bridge', () => {
	it('renders an internally verified quote in a hidden hardened Electron window', async () => {
		const printToPDF = vi.fn().mockResolvedValue(Buffer.from('%PDF-native'));
		const once = vi.fn((_event: string, listener: () => void) => listener());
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

		const response = await bridge.handle(new Request('http://127.0.0.1:8765/quote', {
			method: 'POST',
			headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' },
			body: JSON.stringify({ quoteId: 'quote-123' })
		}), '127.0.0.1');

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

		expect(missingToken.status).toBe(403);
		expect(remotePeer.status).toBe(403);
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
});
