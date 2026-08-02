import { describe, expect, it, vi } from 'vitest';
import { hardenDesktopWindow } from './electron-window';

describe('hardenDesktopWindow', () => {
	it('blocks external navigation and every popup window', () => {
		const willNavigate = vi.fn();
		const setWindowOpenHandler = vi.fn();
		const show = vi.fn();
		const openExternal = vi.fn();
		const window = {
			show,
			on: vi.fn((event: string, handler: () => void) => {
				if (event === 'ready-to-show') handler();
			}),
			webContents: { on: willNavigate, setWindowOpenHandler }
		};

		hardenDesktopWindow(window, 'http://127.0.0.1:4567', openExternal);

		expect(show).toHaveBeenCalledOnce();
		expect(setWindowOpenHandler).toHaveBeenCalledWith(expect.any(Function));
		expect(setWindowOpenHandler.mock.calls[0][0]({ url: 'https://example.com' })).toEqual({ action: 'deny' });
		expect(openExternal).toHaveBeenCalledWith('https://example.com');
		expect(willNavigate).toHaveBeenCalledWith('will-navigate', expect.any(Function));

		const preventDefault = vi.fn();
		willNavigate.mock.calls[0][1]({ preventDefault }, 'https://example.com');
		expect(preventDefault).toHaveBeenCalledOnce();
	});

	it('denies unsafe popup schemes without delegating them to the operating system', () => {
		const setWindowOpenHandler = vi.fn();
		const openExternal = vi.fn();
		const window = {
			show: vi.fn(),
			on: vi.fn(),
			webContents: { on: vi.fn(), setWindowOpenHandler }
		};

		hardenDesktopWindow(window, 'http://127.0.0.1:4567', openExternal);
		const popup = setWindowOpenHandler.mock.calls[0][0];

		for (const url of [
			'http://example.com',
			'file:///etc/passwd',
			'javascript:alert(1)',
			'http://127.0.0.1:4567/invoices'
		]) {
			expect(popup({ url })).toEqual({ action: 'deny' });
		}
		expect(openExternal).not.toHaveBeenCalled();
	});

	it('blocks remote subframe navigation while allowing the local server origin', () => {
		const webContentsOn = vi.fn();
		const window = {
			show: vi.fn(),
			on: vi.fn(),
			webContents: { on: webContentsOn, setWindowOpenHandler: vi.fn() }
		};

		hardenDesktopWindow(window, 'http://127.0.0.1:4567', vi.fn());
		const frameNavigation = webContentsOn.mock.calls.find(
			([event]) => event === 'will-frame-navigate'
		)?.[1];
		const remotePreventDefault = vi.fn();
		const localPreventDefault = vi.fn();

		frameNavigation({ preventDefault: remotePreventDefault }, 'https://example.com/embed');
		frameNavigation({ preventDefault: localPreventDefault }, 'http://127.0.0.1:4567/embed');

		expect(remotePreventDefault).toHaveBeenCalledOnce();
		expect(localPreventDefault).not.toHaveBeenCalled();
	});
});
