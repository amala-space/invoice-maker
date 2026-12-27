export interface UpdateCheckOutcome {
	updateInfo?: { version?: string };
}

export interface ElectronAutoUpdater {
	autoDownload: boolean;
	autoInstallOnAppQuit: boolean;
	on(event: 'update-available' | 'update-downloaded' | 'error', listener: () => void): unknown;
	checkForUpdates(): Promise<UpdateCheckOutcome | null | undefined>;
	downloadUpdate(): Promise<unknown>;
	quitAndInstall(): void;
}

export interface DesktopUpdateStatus {
	currentVersion: string;
	availableVersion?: string;
	state: 'available' | 'up-to-date' | 'error';
}

export interface DesktopUpdater {
	start(): Promise<void>;
	/** On-demand check, so a user never has to guess whether their build is current. */
	checkNow(): Promise<DesktopUpdateStatus>;
}

export interface DesktopUpdaterDependencies {
	isPackaged: boolean;
	updater: ElectronAutoUpdater;
	currentVersion: string;
	confirmDownload?(): Promise<boolean>;
	confirmRestart?(): Promise<boolean>;
	reportError?(message: string): void;
}

/**
 * Starts the public-release update check only in an installed application.
 * electron-updater handles download and NSIS restart installation itself.
 */
export function createDesktopUpdater({
	isPackaged,
	updater,
	currentVersion,
	confirmDownload = async () => false,
	confirmRestart = async () => false,
	reportError = (message) => console.error(`[InvoiceOS updater] ${message}`)
}: DesktopUpdaterDependencies): DesktopUpdater {
	let downloadRequested = false;

	async function requestDownload(): Promise<void> {
		if (downloadRequested) return;
		try {
			if (!(await confirmDownload())) return;
			downloadRequested = true;
			await updater.downloadUpdate();
		} catch {
			downloadRequested = false;
			reportError('Update download failed');
		}
	}

	async function requestRestart(): Promise<void> {
		try {
			if (await confirmRestart()) updater.quitAndInstall();
		} catch {
			reportError('Update restart prompt failed');
		}
	}

	return {
		async start(): Promise<void> {
			if (!isPackaged) return;

			updater.autoDownload = false;
			updater.autoInstallOnAppQuit = false;
			updater.on('update-available', () => void requestDownload());
			updater.on('update-downloaded', () => void requestRestart());
			updater.on('error', () => reportError('Update check failed'));
			try {
				await updater.checkForUpdates();
			} catch {
				// Update errors can include provider URLs or request details; keep logs safe and actionable.
				reportError('Update check failed');
			}
		},

		async checkNow(): Promise<DesktopUpdateStatus> {
			// A development build has no release feed, so report it as current rather than failing.
			if (!isPackaged) return { currentVersion, state: 'up-to-date' };
			try {
				const outcome = await updater.checkForUpdates();
				const availableVersion = outcome?.updateInfo?.version;
				return availableVersion && availableVersion !== currentVersion
					? { currentVersion, availableVersion, state: 'available' }
					: { currentVersion, state: 'up-to-date' };
			} catch {
				reportError('Update check failed');
				return { currentVersion, state: 'error' };
			}
		}
	};
}
