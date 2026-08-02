import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { closeDb } from '$lib/server/db';
import { createQuote, issueQuote } from '$lib/server/repos/quotes';

const { generateQuotePdf } = vi.hoisted(() => ({
	generateQuotePdf: vi.fn().mockResolvedValue(Buffer.from('%PDF-desktop'))
}));
vi.mock('$lib/server/pdf', () => ({ generateQuotePdf }));
import { GET } from './+server';

let dir: string;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-quote-pdf-'));
	process.env.DATA_DIR = dir;
});
afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	vi.clearAllMocks();
	fs.rmSync(dir, { recursive: true, force: true });
});

test('keeps the quote PDF download headers while using the selected PDF provider', async () => {
	const quote = issueQuote(createQuote({
		customerId: null,
		customerSnapshot: {
			name: 'Acme', ico: '', dic: '', icDph: '', street: '', city: '', zip: '', country: 'SK', email: '', phone: '', tags: []
		},
		currency: 'EUR', issueDate: '2026-08-02', validUntil: '2026-08-16', vatMode: 'non_vat', items: [], note: ''
	}).id)!;

	const response = await GET({
		params: { id: quote.id }, url: new URL('http://127.0.0.1:4567/api/quotes/test/pdf')
	} as never);

	expect(response.headers.get('content-type')).toBe('application/pdf');
	expect(response.headers.get('content-disposition')).toBe('attachment; filename="CP-2026-001.pdf"');
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(await response.text()).toBe('%PDF-desktop');
	expect(generateQuotePdf).toHaveBeenCalledWith({ id: quote.id, number: quote.number, origin: 'http://127.0.0.1:4567' });
});
