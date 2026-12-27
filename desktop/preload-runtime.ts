/** The only channel the renderer may invoke. Nothing else crosses the bridge. */
export const UPDATE_CHECK_CHANNEL = 'desktop:check-for-updates';

export interface DesktopUpdateStatus {
	currentVersion: string;
	/** Version offered by the release feed, when it is newer than the running build. */
	availableVersion?: string;
	state: 'available' | 'up-to-date' | 'error';
}

export type ChannelInvoker = (channel: string) => Promise<unknown>;

/**
 * The renderer gets exactly one argument-less call: ask the host whether a newer
 * release exists. No Node, filesystem, process, or general IPC access.
 */
export function createDesktopApi(invoke: ChannelInvoker) {
	return Object.freeze({
		checkForUpdates: (): Promise<DesktopUpdateStatus> =>
			invoke(UPDATE_CHECK_CHANNEL) as Promise<DesktopUpdateStatus>
	});
}
