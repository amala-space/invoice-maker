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

export async function generateQuotePdf(input: {
	id: string;
	number: string;
	origin: string;
}): Promise<Buffer> {
	const outputPath = quotePdfPath(input.number);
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
