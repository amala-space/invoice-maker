export interface ElectronAutoUpdater {
	autoDownload: boolean;
	autoInstallOnAppQuit: boolean;
	checkForUpdatesAndNotify(): Promise<unknown>;
}

export interface DesktopUpdater {
	start(): Promise<void>;
}

export interface DesktopUpdaterDependencies {
	isPackaged: boolean;
	updater: ElectronAutoUpdater;
	reportError?(message: string): void;
}

/**
 * Starts the public-release update check only in an installed application.
 * electron-updater handles download and NSIS restart installation itself.
 */
export function createDesktopUpdater({
	isPackaged,
	updater,
	reportError = (message) => console.error(`[InvoiceOS updater] ${message}`)
}: DesktopUpdaterDependencies): DesktopUpdater {
	return {
		async start(): Promise<void> {
			if (!isPackaged) return;

			updater.autoDownload = true;
			updater.autoInstallOnAppQuit = true;
			try {
				await updater.checkForUpdatesAndNotify();
			} catch {
				// Update errors can include provider URLs or request details; keep logs safe and actionable.
				reportError('Update check failed');
			}
		}
	};
}
