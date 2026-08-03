import { describe, expect, it, vi } from 'vitest';
import { createDesktopUpdater } from './updater';

describe('desktop updater', () => {
	it('does not contact the release feed during development', async () => {
		const on = vi.fn();
		const checkForUpdates = vi.fn();
		const updater = {
			autoDownload: true,
			autoInstallOnAppQuit: true,
			on,
			checkForUpdates,
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		};

		await createDesktopUpdater({ isPackaged: false, currentVersion: '0.1.1', updater }).start();

		expect(checkForUpdates).not.toHaveBeenCalled();
		expect(on).not.toHaveBeenCalled();
		expect(updater.autoDownload).toBe(true);
	});

	it('asks before explicitly downloading an available packaged update', async () => {
		const listeners = new Map<string, () => void>();
		const updater = {
			autoDownload: true,
			autoInstallOnAppQuit: true,
			on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
			checkForUpdates: vi.fn().mockResolvedValue(undefined),
			downloadUpdate: vi.fn().mockResolvedValue(undefined),
			quitAndInstall: vi.fn()
		};
		const confirmDownload = vi.fn().mockResolvedValue(true);

		await createDesktopUpdater({ isPackaged: true, currentVersion: '0.1.1', updater, confirmDownload }).start();
		listeners.get('update-available')?.();
		await vi.waitFor(() => expect(updater.downloadUpdate).toHaveBeenCalledOnce());

		expect(updater.autoDownload).toBe(false);
		expect(updater.autoInstallOnAppQuit).toBe(false);
		expect(updater.checkForUpdates).toHaveBeenCalledOnce();
		expect(confirmDownload).toHaveBeenCalledOnce();
	});

	it('does not download an available update when download confirmation is declined', async () => {
		const listeners = new Map<string, () => void>();
		const updater = {
			autoDownload: false,
			autoInstallOnAppQuit: false,
			on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
			checkForUpdates: vi.fn().mockResolvedValue(undefined),
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		};
		const confirmDownload = vi.fn().mockResolvedValue(false);

		await createDesktopUpdater({ isPackaged: true, currentVersion: '0.1.1', updater, confirmDownload }).start();
		listeners.get('update-available')?.();
		await vi.waitFor(() => expect(confirmDownload).toHaveBeenCalledOnce());

		expect(updater.downloadUpdate).not.toHaveBeenCalled();
	});

	it('defers a downloaded update when restart is declined', async () => {
		const listeners = new Map<string, () => void>();
		const updater = {
			autoDownload: false,
			autoInstallOnAppQuit: false,
			on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
			checkForUpdates: vi.fn().mockResolvedValue(undefined),
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		};

		const confirmRestart = vi.fn().mockResolvedValue(false);
		await createDesktopUpdater({ isPackaged: true, currentVersion: '0.1.1', updater, confirmRestart }).start();
		listeners.get('update-downloaded')?.();
		await vi.waitFor(() => expect(confirmRestart).toHaveBeenCalledOnce());
		expect(updater.quitAndInstall).not.toHaveBeenCalled();
	});

	it('restarts only after the user accepts a downloaded update', async () => {
		const listeners = new Map<string, () => void>();
		const updater = {
			autoDownload: false,
			autoInstallOnAppQuit: false,
			on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
			checkForUpdates: vi.fn().mockResolvedValue(undefined),
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		};

		await createDesktopUpdater({ isPackaged: true, currentVersion: '0.1.1', updater, confirmRestart: vi.fn().mockResolvedValue(true) }).start();
		listeners.get('update-downloaded')?.();
		await vi.waitFor(() => expect(updater.quitAndInstall).toHaveBeenCalledOnce());
	});

	it('contains updater event errors without exposing error details', async () => {
		const listeners = new Map<string, () => void>();
		const reportError = vi.fn();
		const updater = {
			autoDownload: false,
			autoInstallOnAppQuit: false,
			on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
			checkForUpdates: vi.fn().mockResolvedValue(undefined),
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		};

		await createDesktopUpdater({ isPackaged: true, currentVersion: '0.1.1', updater, reportError }).start();
		listeners.get('error')?.();

		expect(reportError).toHaveBeenCalledWith('Update check failed');
	});

	it('contains update errors without exposing error details', async () => {
		const checkForUpdates = vi.fn().mockRejectedValue(
			new Error('authorization=private-token')
		);
		const reportError = vi.fn();

		await expect(
			createDesktopUpdater({
				isPackaged: true,
				currentVersion: '0.1.1',
				updater: {
					autoDownload: false,
					autoInstallOnAppQuit: false,
					on: vi.fn(),
					checkForUpdates,
					downloadUpdate: vi.fn(),
					quitAndInstall: vi.fn()
				},
				reportError
			}).start()
		).resolves.toBeUndefined();

		expect(reportError).toHaveBeenCalledWith('Update check failed');
		expect(reportError).not.toHaveBeenCalledWith(expect.stringContaining('private-token'));
	});
});

describe('on-demand update check', () => {
	function updaterStub(checkForUpdates: () => Promise<unknown>) {
		return {
			autoDownload: false,
			autoInstallOnAppQuit: false,
			on: vi.fn(),
			checkForUpdates,
			downloadUpdate: vi.fn(),
			quitAndInstall: vi.fn()
		} as unknown as Parameters<typeof createDesktopUpdater>[0]['updater'];
	}

	it('reports a newer release, an up-to-date build, and a failed check', async () => {
		const newer = createDesktopUpdater({
			isPackaged: true,
			currentVersion: '0.1.1',
			updater: updaterStub(async () => ({ updateInfo: { version: '0.2.0' } }))
		});
		await expect(newer.checkNow()).resolves.toEqual({
			currentVersion: '0.1.1',
			availableVersion: '0.2.0',
			state: 'available'
		});

		const current = createDesktopUpdater({
			isPackaged: true,
			currentVersion: '0.1.1',
			updater: updaterStub(async () => ({ updateInfo: { version: '0.1.1' } }))
		});
		await expect(current.checkNow()).resolves.toEqual({ currentVersion: '0.1.1', state: 'up-to-date' });

		const reportError = vi.fn();
		const failing = createDesktopUpdater({
			isPackaged: true,
			currentVersion: '0.1.1',
			updater: updaterStub(async () => {
				throw new Error('feed unreachable at https://example.invalid');
			}),
			reportError
		});
		await expect(failing.checkNow()).resolves.toEqual({ currentVersion: '0.1.1', state: 'error' });
		expect(reportError).toHaveBeenCalledWith('Update check failed');
	});

	it('never contacts the feed from a development build', async () => {
		const checkForUpdates = vi.fn();
		const updater = createDesktopUpdater({
			isPackaged: false,
			currentVersion: '0.0.1',
			updater: updaterStub(checkForUpdates)
		});
		await expect(updater.checkNow()).resolves.toEqual({ currentVersion: '0.0.1', state: 'up-to-date' });
		expect(checkForUpdates).not.toHaveBeenCalled();
	});
});
