import net from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import {
	dataDirectory,
	reserveLoopbackPort,
	serverEnvironment,
	waitForServer
} from './runtime';

describe('dataDirectory', () => {
	it('uses the repository data directory during development', () => {
		expect(dataDirectory('/users/ada/AppData/Roaming/Invoice Maker', false, '/projects/invoice-maker')).toBe(
			'/projects/invoice-maker/data'
		);
	});

	it('uses the per-user application data directory when packaged', () => {
		expect(dataDirectory('C:/Users/Ada/AppData/Roaming', true, '/projects/invoice-maker')).toBe(
			'C:/Users/Ada/AppData/Roaming/Invoice Maker/data'
		);
	});
});

describe('serverEnvironment', () => {
	it('provides the exact loopback server overrides without mutating process state', () => {
		const originalDataDirectory = process.env.INVOICE_MAKER_DATA_DIR;

		expect(
			serverEnvironment({ dataDir: 'C:/Invoice Maker/data', host: '127.0.0.1', port: 4567 })
		).toEqual({
				INVOICE_MAKER_DATA_DIR: 'C:/Invoice Maker/data',
				HOST: '127.0.0.1',
				PORT: '4567',
				ORIGIN: 'http://127.0.0.1:4567'
			});

		expect(process.env.INVOICE_MAKER_DATA_DIR).toBe(originalDataDirectory);
	});

	it('rejects a host that is not the required loopback address', () => {
		expect(() =>
			serverEnvironment({ dataDir: 'C:/Invoice Maker/data', host: '0.0.0.0', port: 4567 })
		).toThrow('Desktop server host must be 127.0.0.1');
	});
});

describe('reserveLoopbackPort', () => {
	it('returns a positive integer port released from a loopback probe', async () => {
		const port = await reserveLoopbackPort();

		expect(Number.isInteger(port)).toBe(true);
		expect(port).toBeGreaterThan(0);

		await new Promise<void>((resolve, reject) => {
			const server = net.createServer();
			server.once('error', reject);
			server.listen({ host: '127.0.0.1', port }, () => {
				server.close((error) => (error ? reject(error) : resolve()));
			});
		});
	});
});

describe('waitForServer', () => {
	it('retries until a successful loopback response is returned', async () => {
		const fetch = vi
			.fn<(_: string) => Promise<{ ok: boolean }>>()
			.mockResolvedValueOnce({ ok: false })
			.mockRejectedValueOnce(new Error('server still starting'))
			.mockResolvedValueOnce({ ok: true });
		const sleep = vi.fn<(_: number) => Promise<void>>().mockResolvedValue();

		await expect(
			waitForServer('http://127.0.0.1:4567', { fetch, sleep, intervalMs: 1 })
		).resolves.toBeUndefined();

		expect(fetch).toHaveBeenCalledTimes(3);
		expect(sleep).toHaveBeenCalledTimes(2);
	});

	it('fails with a useful error when the readiness timeout elapses', async () => {
		let now = 0;
		const fetch = vi.fn<(_: string) => Promise<{ ok: boolean }>>().mockResolvedValue({ ok: false });
		const sleep = vi.fn(async (milliseconds: number) => {
			now += milliseconds;
		});

		await expect(
			waitForServer('http://127.0.0.1:4567', {
				fetch,
				sleep,
				now: () => now,
				intervalMs: 10,
				timeoutMs: 20
			})
		).rejects.toThrow('Timed out waiting for server at http://127.0.0.1:4567 after 20ms');

		expect(fetch).toHaveBeenCalledTimes(2);
	});
});
