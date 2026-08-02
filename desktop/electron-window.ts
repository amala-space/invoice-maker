import { isAllowedLoopbackNavigation } from './host.js';

interface NavigationEvent {
	preventDefault(): void;
}

interface DesktopBrowserWindow {
	show(): void;
	on(event: 'ready-to-show', listener: () => void): void;
	webContents: {
		on(
			event: 'will-navigate' | 'will-frame-navigate',
			listener: (event: NavigationEvent, url: string) => void
		): void;
		setWindowOpenHandler(listener: (details: { url: string }) => { action: 'deny' }): void;
	};
}

export type ExternalLinkOpener = (url: string) => Promise<void> | void;

function isSafeExternalHttpsUrl(targetUrl: string, origin: string): boolean {
	try {
		const parsed = new URL(targetUrl);
		return parsed.protocol === 'https:' && parsed.origin !== origin;
	} catch {
		return false;
	}
}

/** Apply navigation rules that keep the renderer confined to its local server. */
export function hardenDesktopWindow(
	window: DesktopBrowserWindow,
	origin: string,
	openExternal: ExternalLinkOpener
): void {
	window.on('ready-to-show', () => window.show());
	const preventExternalNavigation = (event: NavigationEvent, targetUrl: string) => {
		if (!isAllowedLoopbackNavigation(targetUrl, origin)) event.preventDefault();
	};
	window.webContents.on('will-navigate', preventExternalNavigation);
	window.webContents.on('will-frame-navigate', preventExternalNavigation);
	window.webContents.setWindowOpenHandler(({ url }) => {
		if (isSafeExternalHttpsUrl(url, origin)) void Promise.resolve(openExternal(url)).catch(() => undefined);
		return { action: 'deny' };
	});
}
