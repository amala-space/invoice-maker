import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { UPDATE_CHECK_CHANNEL } from './preload-runtime.js';
import { hardenDesktopWindow } from './electron-window.js';
import { createDesktopHost } from './host.js';
import { createDesktopMain } from './main-runtime.js';
import { createSlovakMenuTemplate } from './menu.js';
import { createNativePdfBridge, type NativePdfBridge } from './pdf-bridge.js';
import { generatePdfBridgeToken, reserveLoopbackPort, waitForServer } from './runtime.js';
import { createDesktopUpdater } from './updater.js';

const preloadPath = path.join(__dirname, 'preload.cjs');
const pdfBridgeToken = generatePdfBridgeToken();
let nativePdfBridge: NativePdfBridge | undefined;
let mainWindow: BrowserWindow | undefined;

const MAX_LOG_BYTES = 1_000_000;

/** A packaged Windows app has no console, so server errors need a file support can ask for. */
function appendErrorLog(text: string): void {
	try {
		const file = path.join(app.getPath('userData'), 'logs', 'server.log');
		mkdirSync(path.dirname(file), { recursive: true });
		if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG_BYTES) rmSync(file);
		appendFileSync(file, `${new Date().toISOString()} ${text}\n`);
	} catch {
		// Logging must never take the app down.
	}
}

function logServerOutput(stream: 'stdout' | 'stderr', output: Buffer): void {
	const text = output.toString().replaceAll(pdfBridgeToken, '[redacted]');
	if (stream === 'stderr') {
		console.error(`[InvoiceOS server] ${text}`);
		appendErrorLog(text);
	}
	else console.info(`[InvoiceOS server] ${text}`);
}

const host = createDesktopHost({
	userDataPath: app.getPath('userData'),
	appPath: app.getAppPath(),
	isPackaged: app.isPackaged,
	electronExecutable: process.execPath,
	preloadPath,
	reservePort: reserveLoopbackPort,
	waitForServer,
	mkdir: mkdirSync,
	spawn: (command, args, options) => {
		const child = spawn(command, args, options);
		child.stdout?.on('data', (output: Buffer) => logServerOutput('stdout', output));
		child.stderr?.on('data', (output: Buffer) => logServerOutput('stderr', output));
		return child;
	},
	createWindow: (options) => {
		const window = new BrowserWindow(options);
		const origin = host.getOrigin();
		if (!origin) throw new Error('Desktop window was requested before a local server origin existed');
		mainWindow = window;
		// The hidden PDF window outlives this one, so 'window-all-closed' alone would never fire.
		window.on('closed', () => app.quit());
		hardenDesktopWindow(window, origin, (url) => shell.openExternal(url));
		return window;
	},
	generateToken: () => pdfBridgeToken,
	startPdfBridge: async ({ origin, token }) => {
		nativePdfBridge?.stop();
		nativePdfBridge = createNativePdfBridge({
			origin,
			token,
			createWindow: (options) => new BrowserWindow(options),
			reportError: (message) => console.error(`[InvoiceOS PDF bridge] ${message}`)
		});
		return nativePdfBridge.start();
	},
	stopPdfBridge: () => {
		nativePdfBridge?.stop();
		nativePdfBridge = undefined;
	},
	onServerExit: () => {
		appendErrorLog('Server exited unexpectedly');
		dialog.showErrorBox('InvoiceOS', 'Aplikácia sa neočakávane zastavila. Uložené údaje zostali zachované. Spustite ju, prosím, znova.');
		app.quit();
	}
});

const desktopUpdater = createDesktopUpdater({
	isPackaged: app.isPackaged,
	updater: autoUpdater,
	currentVersion: app.getVersion(),
	confirmDownload: async () => {
		const result = await dialog.showMessageBox({
			type: 'info',
			title: 'Dostupná aktualizácia',
			message: 'K dispozícii je novšia verzia aplikácie InvoiceOS.',
			buttons: ['Stiahnuť aktualizáciu', 'Neskôr'],
			defaultId: 1,
			cancelId: 1
		});
		return result.response === 0;
	},
	confirmRestart: async () => {
		const result = await dialog.showMessageBox({
			type: 'info',
			title: 'Aktualizácia je pripravená',
			message: 'Aktualizácia je stiahnutá. Reštartovať InvoiceOS a nainštalovať ju teraz?',
			buttons: ['Reštartovať teraz', 'Neskôr'],
			defaultId: 1,
			cancelId: 1
		});
		return result.response === 0;
	},
	reportError: (message) => console.error(`[InvoiceOS updater] ${message}`)
});

// The renderer's Settings page asks for this; downloading still needs the user's confirmation.
ipcMain.handle(UPDATE_CHECK_CHANNEL, () => desktopUpdater.checkNow());

Menu.setApplicationMenu(
	Menu.buildFromTemplate(
		createSlovakMenuTemplate({
			checkForUpdates: async () => {
				const status = await desktopUpdater.checkNow();
				// An available update is announced by the updater's own download prompt.
				if (status.state === 'available') return;
				await dialog.showMessageBox({
					type: status.state === 'error' ? 'warning' : 'info',
					title: 'Aktualizácie',
					message:
						status.state === 'error'
							? 'Kontrolu aktualizácií sa nepodarilo dokončiť.'
							: `Používate najnovšiu verziu (${status.currentVersion}).`,
					buttons: ['Zavrieť']
				});
			},
			showAbout: async () => {
				await dialog.showMessageBox({
					type: 'info',
					title: 'O aplikácii InvoiceOS',
					message: `InvoiceOS ${app.getVersion()}`,
					detail: 'Fakturácia pre slovenských podnikateľov. Všetky údaje zostávajú vo vašom počítači.',
					buttons: ['Zavrieť']
				});
			}
		}) as Parameters<typeof Menu.buildFromTemplate>[0]
	)
);

const desktopMain = createDesktopMain({
	app,
	host,
	updater: desktopUpdater,
	showStartupError: (title, detail) => dialog.showErrorBox(title, detail)
});

// A second copy would open the same database, so hand over to the running window instead.
if (app.requestSingleInstanceLock()) {
	app.on('second-instance', () => {
		if (!mainWindow || mainWindow.isDestroyed()) return;
		if (mainWindow.isMinimized()) mainWindow.restore();
		mainWindow.focus();
	});
	void desktopMain.start();
} else {
	app.quit();
}
