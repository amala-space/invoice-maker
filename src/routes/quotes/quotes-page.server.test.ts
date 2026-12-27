import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { closeDb } from '$lib/server/db';
import { createCustomer } from '$lib/server/repos/customers';
import { createQuote, getQuote, issueQuote, listQuotes } from '$lib/server/repos/quotes';
import { EMPTY_COMPANY, saveCompany } from '$lib/server/repos/settings';
import { actions as detailActions } from './[id]/+page.server';
import { actions as newActions } from './new/+page.server';

let dir: string;

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-quotes-route-'));
	process.env.DATA_DIR = dir;
	saveCompany({ ...EMPTY_COMPANY, name: 'Dodávateľ', ico: '11111111', street: 'Hlavná 1', city: 'Nitra' });
});

afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

const customer = {
	name: 'Acme s. r. o.', ico: '12345678', dic: '', icDph: '', street: '', city: 'Bratislava', zip: '',
	country: 'SK', email: '', phone: '', tags: []
};

function quoteForm(customerId: string): FormData {
	const form = new FormData();
	form.set('customerId', customerId);
	form.set('currency', 'EUR');
	form.set('issueDate', '2026-08-02');
	form.set('validUntil', '2026-08-16');
	form.set('vatMode', 'non_vat');
	form.set('itemDescription', 'Návrh riešenia');
	form.set('itemQuantity', '1');
	form.set('itemUnit', 'ks');
	form.set('itemPrice', '100');
	form.set('itemVatRate', '0');
	form.set('itemDiscount', '0');
	form.set('note', 'Platí 14 dní.');
	form.set('intent', 'issue');
	return form;
}

test('issues a quotation from the new-document action', async () => {
	const saved = createCustomer(customer);
	await expect(
		newActions.default({ request: new Request('http://localhost/quotes/new', { method: 'POST', body: quoteForm(saved.id) }) } as never)
	).rejects.toMatchObject({ status: 303, location: expect.stringMatching(/^\/quotes\//) });

	expect(listQuotes()).toHaveLength(1);
	expect(listQuotes()[0]).toMatchObject({ status: 'issued', validUntil: '2026-08-16' });
});

test('converts an issued quotation once and rejects a second conversion', async () => {
	const saved = createCustomer(customer);
	const quote = issueQuote(createQuote({
		customerId: saved.id, currency: 'EUR', issueDate: '2026-08-02', validUntil: '2026-08-16', vatMode: 'non_vat',
		items: [{ description: 'Návrh', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }], note: ''
	}).id)!;

	try {
		detailActions.convert({ params: { id: quote.id } } as never);
		expect.unreachable('conversion must redirect to the new invoice draft');
	} catch (cause) {
		expect(cause).toMatchObject({ status: 303, location: expect.stringMatching(/^\/invoices\//) });
	}
	expect(getQuote(quote.id)?.convertedInvoiceId).toBeTruthy();

	expect(detailActions.convert({ params: { id: quote.id } } as never)).toMatchObject({
		status: 400,
		data: { message: expect.stringMatching(/už bola premenená/) }
	});
});

test('refuses to issue while supplier details are missing and creates nothing', async () => {
	saveCompany(EMPTY_COMPANY);
	const saved = createCustomer(customer);
	const result = await newActions.default({
		request: new Request('http://localhost/quotes/new', { method: 'POST', body: quoteForm(saved.id) })
	} as never);
	expect(result).toMatchObject({ status: 400, data: { message: expect.stringContaining('IČO') } });
	expect(listQuotes()).toHaveLength(0);
});
