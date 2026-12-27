import { describe, expect, it, vi } from 'vitest';
import { createDesktopMain } from './main-runtime';

function createApp() {
	const listeners = new Map<string, () => void>();
	return {
		isPackaged: true,
		whenReady: vi.fn().mockResolvedValue(undefined),
		setAppUserModelId: vi.fn(),
		quit: vi.fn(),
		on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
		listeners
	};
}

describe('desktop main runtime', () => {
	it('starts the updater only after Electron is ready and the local app has launched', async () => {
		const app = createApp();
		const host = { start: vi.fn().mockResolvedValue(undefined), stop: vi.fn() };
		const updater = { start: vi.fn().mockResolvedValue(undefined) };

		const runtime = createDesktopMain({ app, host, updater, showStartupError: vi.fn() });
		await runtime.start();

		expect(app.setAppUserModelId).toHaveBeenCalledWith('space.amala.invoiceos');
		expect(host.start).toHaveBeenCalledOnce();
		expect(updater.start).toHaveBeenCalledOnce();
		expect(host.start.mock.invocationCallOrder[0]).toBeLessThan(updater.start.mock.invocationCallOrder[0]);
	});

	it('shows startup errors, shuts down the host, and never invokes the updater', async () => {
		const app = createApp();
		const host = { start: vi.fn().mockRejectedValue(new Error('server unavailable')), stop: vi.fn() };
		const updater = { start: vi.fn() };
		const showStartupError = vi.fn();

		const runtime = createDesktopMain({ app, host, updater, showStartupError });
		await runtime.start();

		expect(showStartupError).toHaveBeenCalledWith('InvoiceOS sa nepodarilo spustiť', 'server unavailable');
		expect(host.stop).toHaveBeenCalledOnce();
		expect(app.quit).toHaveBeenCalledOnce();
		expect(updater.start).not.toHaveBeenCalled();
	});

	it('stops the local server on app shutdown', async () => {
		const app = createApp();
		const host = { start: vi.fn().mockResolvedValue(undefined), stop: vi.fn() };
		const runtime = createDesktopMain({ app, host, updater: { start: vi.fn() }, showStartupError: vi.fn() });
		await runtime.start();

		app.listeners.get('before-quit')?.();
		expect(host.stop).toHaveBeenCalledOnce();
	});
});
