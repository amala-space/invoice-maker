import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { closeDb } from '$lib/server/db';
import { createCustomer } from '$lib/server/repos/customers';
import { createQuote, issueQuote } from '$lib/server/repos/quotes';
import { load } from './+page.server';

let dir: string;

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-quote-print-'));
	process.env.DATA_DIR = dir;
});

afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

test('loads an issued quotation without payment data', async () => {
	const customer = createCustomer({
		name: 'Acme s. r. o.', ico: '12345678', dic: '', icDph: '', street: '', city: 'Bratislava', zip: '',
		country: 'SK', email: '', phone: '', tags: []
	});
	const quote = issueQuote(createQuote({
		customerId: customer.id, currency: 'EUR', issueDate: '2026-08-02', validUntil: '2026-08-16', vatMode: 'non_vat',
		items: [{ description: 'Návrh', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }], note: ''
	}).id)!;

	const data = await load({ params: { id: quote.id } } as never);
	expect(data).toMatchObject({ quote: { id: quote.id, number: 'CP-2026/001' } });
	expect(data).not.toHaveProperty('paymentQr');
	expect(data).not.toHaveProperty('remainingCents');
});
