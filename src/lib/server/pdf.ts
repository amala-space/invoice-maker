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

/** Same choice for invoices — the packaged desktop app ships no Chromium for Puppeteer. */
export const invoicePdfProvider = quotePdfProvider;

interface PdfDependencies {
	environment?: PdfEnvironment;
	fetch?: typeof globalThis.fetch;
}

async function renderWithDesktopBridge(
	configuration: { url: string; token: string },
	body: Record<string, string>,
	fetcher: typeof globalThis.fetch
): Promise<Buffer> {
	const response = await fetcher(`${configuration.url}/quote`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${configuration.token}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify(body)
	});
	if (!response.ok) throw new Error(`Desktop PDF bridge returned ${response.status}`);
	return Buffer.from(await response.arrayBuffer());
}

async function renderWithPuppeteer(printUrl: string, outputPath: string): Promise<Buffer> {
	const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
	try {
		const page = await browser.newPage();
		// The sheet is server-rendered with an inline QR; waiting for network idle only adds a second.
		await page.goto(printUrl, { waitUntil: 'load', timeout: 30_000 });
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

export async function generateInvoicePdf(
	input: { id: string; number: string; origin: string },
	dependencies: PdfDependencies = {}
): Promise<Buffer> {
	const outputPath = invoicePdfPath(input.number);
	const configuration = desktopBridgeConfiguration(dependencies.environment ?? process.env);
	if (configuration) {
		const pdf = await renderWithDesktopBridge(
			configuration,
			{ invoiceId: input.id },
			dependencies.fetch ?? globalThis.fetch
		);
		fs.writeFileSync(outputPath, pdf);
		return pdf;
	}
	return renderWithPuppeteer(`${input.origin}/invoices/${encodeURIComponent(input.id)}/print`, outputPath);
}

export async function generateQuotePdf(
	input: { id: string; number: string; origin: string },
	dependencies: PdfDependencies = {}
): Promise<Buffer> {
	const outputPath = quotePdfPath(input.number);
	const configuration = desktopBridgeConfiguration(dependencies.environment ?? process.env);
	if (configuration) {
		const pdf = await renderWithDesktopBridge(
			configuration,
			{ quoteId: input.id },
			dependencies.fetch ?? globalThis.fetch
		);
		fs.writeFileSync(outputPath, pdf);
		return pdf;
	}
	return renderWithPuppeteer(`${input.origin}/quotes/${encodeURIComponent(input.id)}/print`, outputPath);
}
