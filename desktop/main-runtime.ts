import type { DesktopHost } from './host.js';
import type { DesktopUpdater } from './updater.js';

export interface DesktopApplication {
	whenReady(): Promise<void>;
	setAppUserModelId(id: string): void;
	quit(): void;
	on(event: 'before-quit' | 'window-all-closed', listener: () => void): void;
}

export interface DesktopMainDependencies {
	app: DesktopApplication;
	host: DesktopHost;
	updater: DesktopUpdater;
	showStartupError(title: string, detail: string): void;
}

export interface DesktopMain {
	start(): Promise<void>;
}

/** Coordinates Electron lifecycle behavior without coupling unit tests to Electron itself. */
export function createDesktopMain({
	app,
	host,
	updater,
	showStartupError
}: DesktopMainDependencies): DesktopMain {
	let isQuitting = false;

	return {
		async start(): Promise<void> {
			app.setAppUserModelId('space.amala.invoiceos');
			app.on('before-quit', () => {
				isQuitting = true;
				host.stop();
			});
			app.on('window-all-closed', () => {
				if (!isQuitting) app.quit();
			});

			try {
				await app.whenReady();
				await host.start();
				await updater.start();
			} catch (error) {
				const detail = error instanceof Error ? error.message : String(error);
				host.stop();
				showStartupError('InvoiceOS sa nepodarilo spustiť', detail);
				isQuitting = true;
				app.quit();
			}
		}
	};
}
