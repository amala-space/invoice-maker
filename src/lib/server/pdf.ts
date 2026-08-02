import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { dataDir } from './db';

export function invoicePdfPath(number: string): string {
	const dir = path.join(dataDir(), 'pdfs');
	fs.mkdirSync(dir, { recursive: true });
	const safeNumber = number.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'invoice';
	return path.join(dir, `${safeNumber}.pdf`);
}

export function quotePdfPath(number: string): string {
	const dir = path.join(dataDir(), 'pdfs', 'quotes');
	fs.mkdirSync(dir, { recursive: true });
	const safeNumber = number.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'quote';
	return path.join(dir, `${safeNumber}.pdf`);
}

type PdfEnvironment = Record<string, string | undefined>;

function desktopBridgeConfiguration(environment: PdfEnvironment): { url: string; token: string } | undefined {
	const url = environment.INVOICEOS_PDF_BRIDGE_URL;
	const token = environment.INVOICEOS_PDF_TOKEN;
	if (!url || !token) return undefined;
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1' || !parsed.port) return undefined;
		return { url: parsed.origin, token };
	} catch {
		return undefined;
	}
}

/** Chooses Electron only when its private, loopback-only bridge is configured. */
export function quotePdfProvider(environment: PdfEnvironment = process.env): 'desktop' | 'puppeteer' {
	return desktopBridgeConfiguration(environment) ? 'desktop' : 'puppeteer';
}

export async function generateInvoicePdf(input: {
	id: string;
	number: string;
	origin: string;
}): Promise<Buffer> {
	const outputPath = invoicePdfPath(input.number);
	const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
	try {
		const page = await browser.newPage();
		await page.goto(`${input.origin}/invoices/${encodeURIComponent(input.id)}/print`, {
			waitUntil: 'networkidle0',
			timeout: 30_000
		});
		await page.emulateMediaType('print');
		await page.pdf({
			path: outputPath,
			format: 'A4',
			printBackground: true,
			margin: { top: '0', right: '0', bottom: '0', left: '0' }
		});
		return fs.readFileSync(outputPath);
	} finally {
		await browser.close();
	}
}

export async function generateQuotePdf(
	input: { id: string; number: string; origin: string },
	dependencies: { environment?: PdfEnvironment; fetch?: typeof globalThis.fetch } = {}
): Promise<Buffer> {
	const outputPath = quotePdfPath(input.number);
	const configuration = desktopBridgeConfiguration(dependencies.environment ?? process.env);
	if (configuration) {
		const response = await (dependencies.fetch ?? globalThis.fetch)(`${configuration.url}/quote`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${configuration.token}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ quoteId: input.id })
		});
		if (!response.ok) throw new Error(`Desktop PDF bridge returned ${response.status}`);
		const pdf = Buffer.from(await response.arrayBuffer());
		fs.writeFileSync(outputPath, pdf);
		return pdf;
	}

	const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
	try {
		const page = await browser.newPage();
		await page.goto(`${input.origin}/quotes/${encodeURIComponent(input.id)}/print`, {
			waitUntil: 'networkidle0',
			timeout: 30_000
		});
		await page.emulateMediaType('print');
		await page.pdf({
			path: outputPath,
			format: 'A4',
			printBackground: true,
			margin: { top: '0', right: '0', bottom: '0', left: '0' }
		});
		return fs.readFileSync(outputPath);
	} finally {
		await browser.close();
	}
}
