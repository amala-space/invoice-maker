import { EventEmitter } from 'node:events';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
	createDesktopHost,
	desktopWindowOptions,
	isAllowedLoopbackNavigation,
	type ChildProcessLike
} from './host';

function eventedChild(): ChildProcessLike & EventEmitter {
	const child = new EventEmitter() as ChildProcessLike & EventEmitter;
	child.killed = false;
	child.kill = vi.fn();
	child.stderr = new EventEmitter();
	return child;
}

describe('desktop host', () => {
	it('uses the app data directory, starts the built server on loopback, then opens a hardened window', async () => {
		const child: ChildProcessLike = { killed: false, kill: vi.fn() };
		const spawn = vi.fn(() => child);
		const createWindow = vi.fn(() => ({ loadURL: vi.fn() }));
		const mkdir = vi.fn();
		const waitForServer = vi.fn().mockResolvedValue(undefined);

		const host = createDesktopHost({
			userDataPath: '/users/ada/AppData/Roaming/InvoiceOS',
			appPath: '/app',
			isPackaged: true,
			electronExecutable: '/app/InvoiceOS.exe',
			preloadPath: '/app/dist-electron/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer,
			mkdir,
			spawn,
			createWindow
		});

		await host.start();

		expect(mkdir).toHaveBeenCalledWith(path.join('/users/ada/AppData/Roaming/InvoiceOS', 'data'), {
			recursive: true
		});
		expect(spawn).toHaveBeenCalledWith('/app/InvoiceOS.exe', [path.join('/app', 'build', 'index.js')], {
			env: expect.objectContaining({
				DATA_DIR: path.join('/users/ada/AppData/Roaming/InvoiceOS', 'data'),
				HOST: '127.0.0.1',
				PORT: '4567',
				ELECTRON_RUN_AS_NODE: '1'
			}),
			stdio: 'pipe'
		});
		expect(waitForServer).toHaveBeenCalledWith('http://127.0.0.1:4567/');
		expect(createWindow).toHaveBeenCalledWith(desktopWindowOptions('/app/dist-electron/preload.js'));
	});

	it('starts the native PDF bridge before the server and passes only its loopback URL to it', async () => {
		const child: ChildProcessLike = { killed: false, kill: vi.fn() };
		const startPdfBridge = vi.fn().mockResolvedValue('http://127.0.0.1:9876');
		const stopPdfBridge = vi.fn();
		const spawn = vi.fn(() => child);
		const host = createDesktopHost({
			userDataPath: '/data', appPath: '/app', isPackaged: false, electronExecutable: '/electron',
			preloadPath: '/preload.js', reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockResolvedValue(undefined), mkdir: vi.fn(), spawn,
			createWindow: vi.fn(() => ({ loadURL: vi.fn() })),
			startPdfBridge,
			stopPdfBridge
		});

		await host.start();
		expect(startPdfBridge).toHaveBeenCalledWith({
			origin: 'http://127.0.0.1:4567',
			token: expect.any(String)
		});
		expect(spawn).toHaveBeenCalledWith('/electron', [path.join('/app', 'build', 'index.js')], expect.objectContaining({
			env: expect.objectContaining({ INVOICEOS_PDF_BRIDGE_URL: 'http://127.0.0.1:9876' })
		}));
		host.stop();
		expect(stopPdfBridge).toHaveBeenCalledOnce();
	});

	it('cleans up the child server when readiness fails', async () => {
		const child: ChildProcessLike = { killed: false, kill: vi.fn() };
		const error = new Error('server did not start');
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockRejectedValue(error),
			mkdir: vi.fn(),
			spawn: vi.fn(() => child),
			createWindow: vi.fn()
		});

		await expect(host.start()).rejects.toThrow('Could not start the local InvoiceOS server: server did not start');
		expect(child.kill).toHaveBeenCalledWith('SIGTERM');
	});

	it('rejects promptly, redacts diagnostics, cleans up, and can retry after a spawn error', async () => {
		const token = 'private-pdf-token';
		const firstChild = eventedChild();
		const secondChild = eventedChild();
		const spawn = vi.fn().mockReturnValueOnce(firstChild).mockReturnValueOnce(secondChild);
		const waitForServer = vi
			.fn()
			.mockImplementationOnce(() => new Promise<void>(() => undefined))
			.mockResolvedValueOnce(undefined);
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer,
			mkdir: vi.fn(),
			spawn,
			createWindow: vi.fn(() => ({ loadURL: vi.fn() })),
			generateToken: () => token
		});

		const starting = host.start();
		await vi.waitFor(() => expect(spawn).toHaveBeenCalledOnce());
		firstChild.emit('error', new Error(`spawn failed: ${token}`));

		await expect(starting).rejects.toThrow('spawn failed: [redacted]');
		expect(firstChild.kill).toHaveBeenCalledWith('SIGTERM');
		await host.start();
		expect(spawn).toHaveBeenCalledTimes(2);
	});

	it('rejects promptly with sanitized stderr context after an early nonzero child exit', async () => {
		const token = 'private-pdf-token';
		const child = eventedChild();
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn(() => new Promise<void>(() => undefined)),
			mkdir: vi.fn(),
			spawn: vi.fn(() => child),
			createWindow: vi.fn(),
			generateToken: () => token
		});

		const starting = host.start();
		await vi.waitFor(() => expect(child.listenerCount('exit')).toBeGreaterThan(0));
		child.stderr.emit('data', Buffer.from(`failed with ${token}`));
		child.emit('exit', 12, null);

		await expect(starting).rejects.toThrow('exit code 12: failed with [redacted]');
		expect(child.kill).toHaveBeenCalledWith('SIGTERM');
	});

	it('rejects promptly and can retry after an early zero-exit child', async () => {
		const firstChild = eventedChild();
		const secondChild = eventedChild();
		const spawn = vi.fn().mockReturnValueOnce(firstChild).mockReturnValueOnce(secondChild);
		const waitForServer = vi
			.fn()
			.mockImplementationOnce(() => new Promise<void>(() => undefined))
			.mockResolvedValueOnce(undefined);
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer,
			mkdir: vi.fn(),
			spawn,
			createWindow: vi.fn(() => ({ loadURL: vi.fn() }))
		});

		const starting = host.start();
		await vi.waitFor(() => expect(firstChild.listenerCount('exit')).toBeGreaterThan(0));
		firstChild.emit('exit', 0, null);

		await expect(starting).rejects.toThrow('exited before readiness with exit code 0');
		expect(firstChild.kill).toHaveBeenCalledWith('SIGTERM');
		await host.start();
		expect(spawn).toHaveBeenCalledTimes(2);
	});

	it('cleans up and can retry when creating the window fails after readiness', async () => {
		const firstChild: ChildProcessLike = { killed: false, kill: vi.fn() };
		const secondChild: ChildProcessLike = { killed: false, kill: vi.fn() };
		const spawn = vi.fn().mockReturnValueOnce(firstChild).mockReturnValueOnce(secondChild);
		const createWindow = vi
			.fn()
			.mockImplementationOnce(() => {
				throw new Error('window creation failed');
			})
			.mockReturnValueOnce({ loadURL: vi.fn() });
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockResolvedValue(undefined),
			mkdir: vi.fn(),
			spawn,
			createWindow
		});

		await expect(host.start()).rejects.toThrow('window creation failed');
		expect(firstChild.kill).toHaveBeenCalledWith('SIGTERM');

		await host.start();
		expect(spawn).toHaveBeenCalledTimes(2);
	});

	it('cleans up and can retry when loading the window fails after readiness', async () => {
		const firstChild: ChildProcessLike = { killed: false, kill: vi.fn() };
		const secondChild: ChildProcessLike = { killed: false, kill: vi.fn() };
		const spawn = vi.fn().mockReturnValueOnce(firstChild).mockReturnValueOnce(secondChild);
		const createWindow = vi
			.fn()
			.mockReturnValueOnce({ loadURL: vi.fn().mockRejectedValue(new Error('page load failed')) })
			.mockReturnValueOnce({ loadURL: vi.fn() });
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockResolvedValue(undefined),
			mkdir: vi.fn(),
			spawn,
			createWindow
		});

		await expect(host.start()).rejects.toThrow('page load failed');
		expect(firstChild.kill).toHaveBeenCalledWith('SIGTERM');

		await host.start();
		expect(spawn).toHaveBeenCalledTimes(2);
	});

	it('terminates the local server on shutdown without killing it twice', async () => {
		const child: ChildProcessLike = { killed: false, kill: vi.fn() };
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockResolvedValue(undefined),
			mkdir: vi.fn(),
			spawn: vi.fn(() => child),
			createWindow: vi.fn(() => ({ loadURL: vi.fn() }))
		});

		await host.start();
		host.stop();
		host.stop();

		expect(child.kill).toHaveBeenCalledTimes(1);
	});

	it('shares concurrent startup work instead of creating duplicate servers or windows', async () => {
		const child: ChildProcessLike = { killed: false, kill: vi.fn() };
		const spawn = vi.fn(() => child);
		const createWindow = vi.fn(() => ({ loadURL: vi.fn() }));
		const host = createDesktopHost({
			userDataPath: '/data',
			appPath: '/app',
			isPackaged: false,
			electronExecutable: '/electron',
			preloadPath: '/preload.js',
			reservePort: vi.fn().mockResolvedValue(4567),
			waitForServer: vi.fn().mockResolvedValue(undefined),
			mkdir: vi.fn(),
			spawn,
			createWindow
		});

		await Promise.all([host.start(), host.start()]);

		expect(host.getOrigin()).toBe('http://127.0.0.1:4567');
		expect(spawn).toHaveBeenCalledOnce();
		expect(createWindow).toHaveBeenCalledOnce();
	});

	it('permits only the assigned loopback origin and disables renderer privileges', () => {
		expect(isAllowedLoopbackNavigation('http://127.0.0.1:4567/invoices', 'http://127.0.0.1:4567')).toBe(
			true
		);
		expect(isAllowedLoopbackNavigation('https://example.com', 'http://127.0.0.1:4567')).toBe(false);
		expect(desktopWindowOptions('/preload.js')).toMatchObject({
			webPreferences: {
				preload: '/preload.js',
				contextIsolation: true,
				nodeIntegration: false,
				sandbox: true
			}
		});
	});
});
