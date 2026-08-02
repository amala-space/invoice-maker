import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { hardenDesktopWindow } from './electron-window.js';
import { createDesktopHost } from './host.js';
import { createNativePdfBridge, type NativePdfBridge } from './pdf-bridge.js';
import { generatePdfBridgeToken, reserveLoopbackPort, waitForServer } from './runtime.js';

const preloadPath = path.join(__dirname, 'preload.cjs');
const pdfBridgeToken = generatePdfBridgeToken();
let isQuitting = false;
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

async function launch(): Promise<void> {
	try {
		await host.start();
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		dialog.showErrorBox('InvoiceOS could not start', detail);
		isQuitting = true;
		app.quit();
	}
}

app.setAppUserModelId('space.amala.invoiceos');
app.whenReady().then(launch);

app.on('before-quit', () => {
	isQuitting = true;
	host.stop();
});

app.on('window-all-closed', () => {
	if (!isQuitting) app.quit();
});
