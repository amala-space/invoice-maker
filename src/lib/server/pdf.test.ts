import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { generateQuotePdf, invoicePdfPath, quotePdfPath, quotePdfProvider } from './pdf';

let dir: string;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-pdf-'));
	process.env.DATA_DIR = dir;
});
afterEach(() => {
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

test('stores PDFs under the data folder with a filesystem-safe invoice number', () => {
	const result = invoicePdfPath('FA-2026/001');
	expect(result).toBe(path.join(dir, 'pdfs', 'FA-2026-001.pdf'));
	expect(fs.statSync(path.dirname(result)).isDirectory()).toBe(true);
});

test('stores quote PDFs separately and selects the native bridge only with loopback desktop configuration', () => {
	expect(quotePdfPath('CP-2026/001')).toBe(path.join(dir, 'pdfs', 'quotes', 'CP-2026-001.pdf'));
	expect(quotePdfProvider({
		INVOICEOS_PDF_BRIDGE_URL: 'http://127.0.0.1:8765', INVOICEOS_PDF_TOKEN: 'private-token'
	})).toBe('desktop');
	expect(quotePdfProvider({
		INVOICEOS_PDF_BRIDGE_URL: 'https://example.com', INVOICEOS_PDF_TOKEN: 'private-token'
	})).toBe('puppeteer');
	expect(quotePdfProvider({ INVOICEOS_PDF_TOKEN: 'private-token' })).toBe('puppeteer');
});

test('returns and stores native Electron PDF bytes when the private bridge is configured', async () => {
	const fetch = async (url: string | URL | Request, init?: RequestInit) => {
		expect(String(url)).toBe('http://127.0.0.1:8765/quote');
		expect(init).toMatchObject({
			method: 'POST', headers: { authorization: 'Bearer private-token' }, body: JSON.stringify({ quoteId: 'quote-123' })
		});
		return new Response(Buffer.from('%PDF-native'), { status: 200 });
	};

	const pdf = await generateQuotePdf(
		{ id: 'quote-123', number: 'CP-2026/001', origin: 'http://127.0.0.1:4567' },
		{
			environment: { INVOICEOS_PDF_BRIDGE_URL: 'http://127.0.0.1:8765', INVOICEOS_PDF_TOKEN: 'private-token' },
			fetch
		}
	);

	expect(pdf).toEqual(Buffer.from('%PDF-native'));
	expect(fs.readFileSync(quotePdfPath('CP-2026/001'))).toEqual(Buffer.from('%PDF-native'));
});
