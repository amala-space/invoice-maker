import net from 'node:net';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
	dataDirectory,
	generatePdfBridgeToken,
	reserveLoopbackPort,
	serverEnvironment,
	waitForServer
} from './runtime';
import type { DesktopServerInput, PdfBridgeToken } from './types';

const pdfToken = '8f6099dc-f0f2-4f0d-9bf1-2fa2f9e5521e' as PdfBridgeToken;
const desktopServerInput: DesktopServerInput = {
	dataDir: 'C:/Invoice Maker/data',
	host: '127.0.0.1',
	port: 4567,
	pdfToken
};

describe('dataDirectory', () => {
	it('uses the repository data directory during development', () => {
		expect(dataDirectory('/users/ada/AppData/Roaming/Invoice Maker', false, '/projects/invoice-maker')).toBe(
			path.join('/projects/invoice-maker', 'data')
		);
	});

	it('uses the per-user application data directory when packaged', () => {
		expect(dataDirectory('C:/Users/Ada/AppData/Roaming/Invoice Maker', true, '/projects/invoice-maker')).toBe(
			path.join('C:/Users/Ada/AppData/Roaming/Invoice Maker', 'data')
		);
	});
});

describe('serverEnvironment', () => {
	it('provides the exact loopback server overrides without mutating process state', () => {
		const originalDataDirectory = process.env.INVOICE_MAKER_DATA_DIR;

		expect(
			serverEnvironment(desktopServerInput)
		).toEqual({
				INVOICE_MAKER_DATA_DIR: 'C:/Invoice Maker/data',
				DATA_DIR: 'C:/Invoice Maker/data',
				HOST: '127.0.0.1',
				PORT: '4567',
				ORIGIN: 'http://127.0.0.1:4567',
				INVOICEOS_PDF_TOKEN: pdfToken
			});

		expect(process.env.INVOICE_MAKER_DATA_DIR).toBe(originalDataDirectory);
	});

	it('rejects a host that is not the required loopback address', () => {
		expect(() =>
			serverEnvironment({ ...desktopServerInput, host: '0.0.0.0' })
		).toThrow('Desktop server host must be 127.0.0.1');
	});
});

describe('generatePdfBridgeToken', () => {
	it('uses an injected UUID source when one is supplied', () => {
		expect(generatePdfBridgeToken(() => pdfToken)).toBe(pdfToken);
	});

	it('creates unique UUID-shaped tokens for each launch', () => {
		const first = generatePdfBridgeToken();
		const second = generatePdfBridgeToken();

		expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
		expect(second).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
		expect(first).not.toBe(second);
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
