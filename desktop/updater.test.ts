import { describe, expect, it, vi } from 'vitest';
import { createDesktopUpdater } from './updater';

describe('desktop updater', () => {
	it('does not contact the release feed during development', async () => {
		const checkForUpdatesAndNotify = vi.fn();
		const updater = { autoDownload: false, autoInstallOnAppQuit: false, checkForUpdatesAndNotify };

		await createDesktopUpdater({ isPackaged: false, updater }).start();

		expect(checkForUpdatesAndNotify).not.toHaveBeenCalled();
		expect(updater.autoDownload).toBe(false);
	});

	it('checks public releases after packaged startup and uses the simple NSIS flow', async () => {
		const checkForUpdatesAndNotify = vi.fn().mockResolvedValue(undefined);
		const updater = { autoDownload: false, autoInstallOnAppQuit: false, checkForUpdatesAndNotify };

		await createDesktopUpdater({ isPackaged: true, updater }).start();

		expect(updater.autoDownload).toBe(true);
		expect(updater.autoInstallOnAppQuit).toBe(true);
		expect(checkForUpdatesAndNotify).toHaveBeenCalledOnce();
	});

	it('contains update failures without exposing error details', async () => {
		const checkForUpdatesAndNotify = vi.fn().mockRejectedValue(
			new Error('authorization=private-token')
		);
		const reportError = vi.fn();

		await expect(
			createDesktopUpdater({
				isPackaged: true,
				updater: { autoDownload: false, autoInstallOnAppQuit: false, checkForUpdatesAndNotify },
				reportError
			}).start()
		).resolves.toBeUndefined();

		expect(reportError).toHaveBeenCalledWith('Update check failed');
		expect(reportError).not.toHaveBeenCalledWith(expect.stringContaining('private-token'));
	});
});
