import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { hardenDesktopWindow } from './electron-window.js';
import { createDesktopHost } from './host.js';
import { createDesktopMain } from './main-runtime.js';
import { createNativePdfBridge, type NativePdfBridge } from './pdf-bridge.js';
import { generatePdfBridgeToken, reserveLoopbackPort, waitForServer } from './runtime.js';
import { createDesktopUpdater } from './updater.js';

const preloadPath = path.join(__dirname, 'preload.cjs');
const pdfBridgeToken = generatePdfBridgeToken();
let nativePdfBridge: NativePdfBridge | undefined;

function logServerOutput(stream: 'stdout' | 'stderr', output: Buffer): void {
	const text = output.toString().replaceAll(pdfBridgeToken, '[redacted]');
	if (stream === 'stderr') console.error(`[InvoiceOS server] ${text}`);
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
	}
});

const desktopMain = createDesktopMain({
	app,
	host,
	updater: createDesktopUpdater({
		isPackaged: app.isPackaged,
		updater: autoUpdater,
		confirmDownload: async () => {
			const result = await dialog.showMessageBox({
				type: 'info',
				title: 'Update available',
				message: 'A newer version of InvoiceOS is available.',
				buttons: ['Download update', 'Later'],
				defaultId: 1,
				cancelId: 1
			});
			return result.response === 0;
		},
		confirmRestart: async () => {
			const result = await dialog.showMessageBox({
				type: 'info',
				title: 'Update ready',
				message: 'The update has downloaded. Restart InvoiceOS to install it now?',
				buttons: ['Restart now', 'Later'],
				defaultId: 1,
				cancelId: 1
			});
			return result.response === 0;
		},
		reportError: (message) => console.error(`[InvoiceOS updater] ${message}`)
	}),
	showStartupError: (title, detail) => dialog.showErrorBox(title, detail)
});

void desktopMain.start();
