import { describe, expect, it, vi } from 'vitest';
import { hardenDesktopWindow } from './electron-window';

describe('hardenDesktopWindow', () => {
	it('blocks external navigation and every popup window', () => {
		const willNavigate = vi.fn();
		const setWindowOpenHandler = vi.fn();
		const show = vi.fn();
		const window = {
			show,
			on: vi.fn((event: string, handler: () => void) => {
				if (event === 'ready-to-show') handler();
			}),
			webContents: { on: willNavigate, setWindowOpenHandler }
		};

		hardenDesktopWindow(window, 'http://127.0.0.1:4567');

		expect(show).toHaveBeenCalledOnce();
		expect(setWindowOpenHandler).toHaveBeenCalledWith(expect.any(Function));
		expect(setWindowOpenHandler.mock.calls[0][0]({ url: 'https://example.com' })).toEqual({ action: 'deny' });
		expect(willNavigate).toHaveBeenCalledWith('will-navigate', expect.any(Function));

		const preventDefault = vi.fn();
		willNavigate.mock.calls[0][1]({ preventDefault }, 'https://example.com');
		expect(preventDefault).toHaveBeenCalledOnce();
	});
});
