import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { closeDb, getDb } from '../db';
import { createCustomer, getCustomer, listCustomers, setCustomerArchived } from './customers';
import {
	addPayment,
	createInvoice,
	deleteInvoice,
	getInvoice,
	getDashboardStats,
	issueInvoice,
	listInvoices,
	updateInvoice
} from './invoices';
import {
	convertQuoteToInvoice,
	createQuote,
	deleteQuote,
	getQuote,
	issueQuote,
	setQuoteStatus,
	updateQuote
} from './quotes';
import {
	getCompany,
	getInvoiceDefaults,
	getQuoteDefaults,
	saveCompany,
	saveInvoiceDefaults
} from './settings';

let dir: string;

const customerInput = {
	name: 'Acme s. r. o.',
	ico: '12345678',
	dic: '2020123456',
	icDph: 'SK2020123456',
	street: 'Hlavná 1',
	city: 'Bratislava',
	zip: '811 01',
	country: 'SK',
	email: 'office@acme.test',
	phone: '',
	tags: ['stály']
};

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-'));
	process.env.DATA_DIR = dir;
});

afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

describe('database and repositories', () => {
	test('migrates a new database once and enables foreign keys', () => {
		const db = getDb();
		expect(db.pragma('user_version', { simple: true })).toBe(3);
		expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
		expect(getQuoteDefaults()).toMatchObject({ numberingScheme: 'CP-YYYY/###', validityDays: 14 });
		expect(() => getDb()).not.toThrow();
	});

	test('persists settings while merging stored values with defaults', () => {
		const company = { ...getCompany(), name: 'Dodávateľ', iban: 'SK3112000000198742637541' };
		saveCompany(company);
		saveInvoiceDefaults({ ...getInvoiceDefaults(), numberingScheme: 'FA-YYYY-###', dueDays: 30 });

		expect(getCompany()).toEqual(company);
		expect(getInvoiceDefaults()).toMatchObject({ numberingScheme: 'FA-YYYY-###', dueDays: 30 });
	});

	test('creates, searches, and archives customers', () => {
		const customer = createCustomer(customerInput);
		expect(getCustomer(customer.id)?.name).toBe('Acme s. r. o.');
		expect(listCustomers({ search: '1234' })).toHaveLength(1);

		setCustomerArchived(customer.id, true);
		expect(listCustomers()).toHaveLength(0);
		expect(listCustomers({ includeArchived: true })[0].archived).toBe(true);
	});

	test('issues immutable snapshots with the next number and records partial/full payment', () => {
		const customer = createCustomer(customerInput);
		saveCompany({ ...getCompany(), name: 'Moja firma', iban: 'SK3112000000198742637541' });
		saveInvoiceDefaults({ ...getInvoiceDefaults(), numberingScheme: 'FA-YYYY-###' });
		const draft = createInvoice({
			customerId: customer.id,
			currency: 'EUR',
			issueDate: '2026-07-05',
			dueDate: '2026-07-19',
			deliveryDate: '2026-07-05',
			vatMode: 'vat',
			items: [
				{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 23, discountPct: 0 }
			],
			note: ''
		});

		const issued = issueInvoice(draft.id);
		expect(issued).toMatchObject({ number: 'FA-2026-001', status: 'issued', variableSymbol: '2026001' });
		expect(issued?.totals.totalCents).toBe(12_300);
		expect(issued?.customerSnapshot?.name).toBe('Acme s. r. o.');
		expect(issued?.supplierSnapshot?.name).toBe('Moja firma');

		addPayment(draft.id, { amountCents: 2_300, date: '2026-07-10', note: 'záloha' });
		expect(getInvoice(draft.id)).toMatchObject({ paidCents: 2_300, status: 'issued' });
		addPayment(draft.id, { amountCents: 10_000, date: '2026-07-11', note: '' });
		expect(getInvoice(draft.id)).toMatchObject({ paidCents: 12_300, status: 'paid' });
		expect(listInvoices()).toHaveLength(1);
	});

	test('updates and deletes drafts but protects issued invoices', () => {
		const customer = createCustomer(customerInput);
		const draft = createInvoice({
			customerId: customer.id,
			currency: 'EUR',
			issueDate: '2026-07-05',
			dueDate: '2026-07-19',
			deliveryDate: '2026-07-05',
			vatMode: 'non_vat',
			items: [],
			note: ''
		});
		expect(updateInvoice(draft.id, { ...draft, note: 'Upravené' })?.note).toBe('Upravené');
		issueInvoice(draft.id);
		expect(() => updateInvoice(draft.id, { ...draft, note: 'Neskoro' })).toThrow('draft');
		expect(() => deleteInvoice(draft.id)).toThrow('draft');

		const disposable = createInvoice({ ...draft, customerId: customer.id });
		deleteInvoice(disposable.id);
		expect(getInvoice(disposable.id)).toBeNull();
	});

	test('issues an invoice-only customer snapshot without creating a customer', () => {
		const snapshot = { ...customerInput };
		const draft = createInvoice({
			customerId: null,
			customerSnapshot: snapshot,
			currency: 'EUR',
			issueDate: '2026-07-05',
			dueDate: '2026-07-19',
			deliveryDate: '2026-07-05',
			vatMode: 'non_vat',
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 5_000, vatRate: 0, discountPct: 0 }],
			note: ''
		});

		expect(draft).toMatchObject({ customerId: null, customerSnapshot: snapshot });
		expect(listCustomers({ includeArchived: true })).toHaveLength(0);
		expect(issueInvoice(draft.id)).toMatchObject({
			status: 'issued',
			customerId: null,
			customerSnapshot: snapshot
		});
	});

	test('aggregates unpaid, overdue, and revenue dashboard totals', () => {
		const customer = createCustomer(customerInput);
		const invoice = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-10',
			deliveryDate: '2026-07-05', vatMode: 'non_vat',
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }], note: ''
		});
		issueInvoice(invoice.id);
		addPayment(invoice.id, { amountCents: 2_000, date: '2026-07-08', note: '' });

		expect(getDashboardStats('2026-07-20')).toMatchObject({
			unpaidCents: 8_000,
			overdueCents: 8_000,
			overdueCount: 1,
			revenueMonthCents: 10_000,
			revenueYearCents: 10_000
		});
	});

	test('issues quotations separately and converts an issued quotation only once', () => {
		const customer = createCustomer(customerInput);
		const input = {
			customerId: customer.id,
			currency: 'EUR',
			issueDate: '2026-08-02',
			validUntil: '2026-08-16',
			vatMode: 'non_vat' as const,
			items: [
				{ description: 'Analýza', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }
			],
			note: 'Platí 14 dní.'
		};
		const draft = createQuote(input);
		expect(updateQuote(draft.id, { ...input, note: 'Aktualizované.' })?.note).toBe('Aktualizované.');
		expect(() => convertQuoteToInvoice(draft.id)).toThrow('issued');

		const issued = issueQuote(draft.id);
		expect(issued).toMatchObject({ status: 'issued', number: 'CP-2026/001' });
		expect(issued?.totals.totalCents).toBe(10_000);
		expect(getDashboardStats('2026-08-20').revenueMonthCents).toBe(0);

		const invoice = convertQuoteToInvoice(draft.id);
		expect(invoice).toMatchObject({ status: 'draft', number: null, customerId: customer.id, items: input.items });
		expect(getQuote(draft.id)?.convertedInvoiceId).toBe(invoice.id);
		expect(() => convertQuoteToInvoice(draft.id)).toThrow('already converted');
		expect(issueInvoice(invoice.id)).toMatchObject({ number: '20260001', status: 'issued' });

		const terminalQuote = issueQuote(createQuote(input).id)!;
		expect(terminalQuote.number).toBe('CP-2026/002');
		expect(setQuoteStatus(terminalQuote.id, 'accepted')).toMatchObject({ status: 'accepted' });
		expect(() => setQuoteStatus(terminalQuote.id, 'rejected')).toThrow('issued');

		const disposable = createQuote(input);
		deleteQuote(disposable.id);
		expect(getQuote(disposable.id)).toBeNull();
	});
});
