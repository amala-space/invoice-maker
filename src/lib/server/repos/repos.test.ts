import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { closeDb, getDb, todayISO } from '../db';
import { createCustomer, getCustomer, listCustomers, setCustomerArchived } from './customers';
import {
	addPayment,
	cancelInvoice,
	createCorrectiveInvoice,
	createInvoice,
	deleteInvoice,
	deletePayment,
	listPayments,
	listCorrections,
	getInvoice,
	getDashboardStats,
	invoiceNumberExists,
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
		expect(db.pragma('user_version', { simple: true })).toBe(7);
		expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
		expect(getQuoteDefaults()).toMatchObject({ numberingScheme: 'CP-YYYY/###', validityDays: 14 });
		expect(() => getDb()).not.toThrow();
	});

	test('adds quotations to an existing version-five database', () => {
		const legacy = new Database(path.join(dir, 'invoiceos.db'));
		legacy.exec(`
			CREATE TABLE customers (id TEXT PRIMARY KEY);
			CREATE TABLE invoices (
				id TEXT PRIMARY KEY,
				bilingual INTEGER NOT NULL DEFAULT 0,
				show_payment_qr INTEGER NOT NULL DEFAULT 1,
				corrects_invoice_id TEXT,
				cancelled_at TEXT NOT NULL DEFAULT '',
				cancel_reason TEXT NOT NULL DEFAULT ''
			);
			PRAGMA user_version = 5;
		`);
		legacy.close();

		const migrated = getDb();
		expect(migrated.pragma('user_version', { simple: true })).toBe(7);
		expect(migrated.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'quotes'").get()).toBeTruthy();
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

	test('issues with a custom number and refuses a duplicate', () => {
		const customer = createCustomer(customerInput);
		const input = {
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat' as const,
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 5_000, vatRate: 0, discountPct: 0 }],
			note: ''
		};
		const first = createInvoice(input);
		expect(issueInvoice(first.id, 'FA-X-42')).toMatchObject({ number: 'FA-X-42', variableSymbol: '42' });
		expect(invoiceNumberExists('FA-X-42')).toBe(true);
		expect(invoiceNumberExists('FA-X-43')).toBe(false);

		const second = createInvoice(input);
		expect(() => issueInvoice(second.id, 'FA-X-42')).toThrow('already used');
		expect(getInvoice(second.id)?.status).toBe('draft');
		// A blank custom number falls back to the scheme.
		expect(issueInvoice(second.id, '  ')?.number).toBe('20260001');
	});

	test('keeps the payment QR on by default and stores a per-invoice opt-out', () => {
		const customer = createCustomer(customerInput);
		const draft = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat', items: [], note: ''
		});
		expect(draft.showPaymentQr).toBe(true);
		expect(updateInvoice(draft.id, { ...draft, showPaymentQr: false })?.showPaymentQr).toBe(false);
		expect(createInvoice({ ...draft, customerId: customer.id, showPaymentQr: false }).showPaymentQr).toBe(false);
	});

	test('prints the register text by default, stores an opt-out, and carries it to corrections', () => {
		const customer = createCustomer(customerInput);
		saveCompany({ ...getCompany(), name: 'Moja firma', register: 'OR OS Bratislava I, vložka 1/B' });
		const draft = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat', items: [], note: ''
		});
		expect(draft.showRegister).toBe(true);
		expect(updateInvoice(draft.id, { ...draft, showRegister: false })?.showRegister).toBe(false);
		const issued = issueInvoice(draft.id)!;
		expect(issued.supplierSnapshot?.register).toBe('OR OS Bratislava I, vložka 1/B');
		expect(createCorrectiveInvoice(issued.id, '2026-08-02').showRegister).toBe(false);
	});

	test('keeps invoices Slovak-only unless bilingual is requested', () => {
		const customer = createCustomer(customerInput);
		const draft = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat', items: [], note: ''
		});
		expect(draft.bilingual).toBe(false);
		expect(updateInvoice(draft.id, { ...draft, bilingual: true })?.bilingual).toBe(true);
		expect(updateInvoice(draft.id, { ...draft, bilingual: false })?.bilingual).toBe(false);
		expect(createInvoice({ ...draft, customerId: customer.id, bilingual: true }).bilingual).toBe(true);
	});

	test('storno voids an issued invoice, keeps its number, and blocks payments', () => {
		const customer = createCustomer(customerInput);
		const draft = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat',
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }],
			note: ''
		});
		expect(() => cancelInvoice(draft.id, 'omyl')).toThrow('draft');
		issueInvoice(draft.id);

		const cancelledInvoice = cancelInvoice(draft.id, ' vystavené omylom ');
		expect(cancelledInvoice).toMatchObject({ status: 'cancelled', cancelReason: 'vystavené omylom' });
		expect(cancelledInvoice?.cancelledAt).not.toBe('');
		expect(cancelledInvoice?.number).toBe('20260001');
		expect(() => addPayment(draft.id, { amountCents: 100, date: '2026-07-10', note: '' })).toThrow('cancelled');
		expect(() => deleteInvoice(draft.id)).toThrow('draft');

		// The number stays reserved: the next invoice takes the following sequence.
		const next = createInvoice({ ...draft, customerId: customer.id });
		expect(issueInvoice(next.id)?.number).toBe('20260002');
		// Cancelling twice is a no-op rather than an error.
		expect(cancelInvoice(draft.id, 'znova')?.cancelReason).toBe('vystavené omylom');
	});

	test('deletes an issued invoice only when explicitly allowed and nothing references it', () => {
		const customer = createCustomer(customerInput);
		const base = {
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'non_vat' as const, note: '',
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }]
		};

		const plain = createInvoice(base);
		issueInvoice(plain.id);
		addPayment(plain.id, { amountCents: 1_000, date: '2026-07-06', note: '' });
		expect(() => deleteInvoice(plain.id)).toThrow('draft');
		deleteInvoice(plain.id, { allowIssued: true });
		expect(getInvoice(plain.id)).toBeNull();
		// Deleting frees the number again — storno is what keeps it reserved.
		const reissued = createInvoice(base);
		expect(issueInvoice(reissued.id)?.number).toBe('20260001');

		const corrected = createInvoice(base);
		issueInvoice(corrected.id);
		createCorrectiveInvoice(corrected.id, '2026-08-02');
		expect(() => deleteInvoice(corrected.id, { allowIssued: true })).toThrow('corrective');
		expect(getInvoice(corrected.id)).not.toBeNull();
	});

	test('a corrective invoice mirrors the original with negative amounts', () => {
		const customer = createCustomer(customerInput);
		const draft = createInvoice({
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19',
			deliveryDate: '2026-07-05', vatMode: 'vat',
			items: [{ description: 'Služba', quantity: 2, unit: 'ks', unitPriceCents: 10_000, vatRate: 23, discountPct: 0 }],
			note: 'pôvodná'
		});
		expect(() => createCorrectiveInvoice(draft.id, '2026-08-02')).toThrow('issued');
		const original = issueInvoice(draft.id)!;

		const credit = createCorrectiveInvoice(original.id, '2026-08-02');
		expect(credit).toMatchObject({
			status: 'draft',
			correctsInvoiceId: original.id,
			customerId: customer.id,
			vatMode: 'vat',
			showPaymentQr: false
		});
		expect(credit.items[0].unitPriceCents).toBe(-10_000);
		expect(credit.note).toContain(original.number);
		expect(listCorrections(original.id).map((row) => row.id)).toEqual([credit.id]);

		const issuedCredit = issueInvoice(credit.id)!;
		expect(issuedCredit.number).toBe('20260002');
		expect(issuedCredit.totals.totalCents).toBe(-24_600);
		expect(() => addPayment(credit.id, { amountCents: 100, date: '2026-08-03', note: '' })).toThrow('corrective');
		expect(() => createCorrectiveInvoice(credit.id, '2026-08-04')).toThrow('again');
	});

	test('dashboard ignores cancelled invoices and subtracts corrective ones', () => {
		const customer = createCustomer(customerInput);
		const base = {
			customerId: customer.id, currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-10',
			deliveryDate: '2026-07-05', vatMode: 'non_vat' as const, note: '',
			items: [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 0, discountPct: 0 }]
		};
		const kept = createInvoice(base);
		issueInvoice(kept.id);
		const voided = createInvoice(base);
		issueInvoice(voided.id);
		cancelInvoice(voided.id, 'omyl');

		expect(getDashboardStats('2026-07-20')).toMatchObject({
			unpaidCents: 10_000, overdueCents: 10_000, overdueCount: 1, revenueMonthCents: 10_000
		});

		const credit = createCorrectiveInvoice(kept.id, '2026-07-06');
		issueInvoice(credit.id);
		expect(getDashboardStats('2026-07-20')).toMatchObject({
			unpaidCents: 0,
			revenueMonthCents: 0,
			// Credit notes stay out of the overdue figures, so the original still shows there.
			overdueCents: 10_000,
			overdueCount: 1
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

	const items = [{ description: 'Služba', quantity: 1, unit: 'ks', unitPriceCents: 10_000, vatRate: 23, discountPct: 0 }];
	const base = {
		currency: 'EUR', issueDate: '2026-07-05', dueDate: '2026-07-19', deliveryDate: '2026-07-05',
		vatMode: 'vat' as const, items, note: ''
	};

	test('backs up daily and before a migration', () => {
		createCustomer(customerInput);
		const daily = path.join(dir, 'backups', `invoiceos-${todayISO()}.db`);
		expect(fs.existsSync(daily)).toBe(true);
		getDb().exec('ALTER TABLE invoices DROP COLUMN show_register; PRAGMA user_version = 6;');
		closeDb();
		getDb();
		const name = fs.readdirSync(path.join(dir, 'backups')).find((file) => file.startsWith('pred-aktualizaciou-v6'))!;
		const copy = new Database(path.join(dir, 'backups', name), { readonly: true });
		expect(copy.pragma('user_version', { simple: true })).toBe(6);
		expect(copy.prepare('SELECT COUNT(*) n FROM customers').get()).toEqual({ n: 1 });
		copy.close();
	});

	test('keeps only the newest 30 daily backups', () => {
		const backups = path.join(dir, 'backups');
		fs.mkdirSync(backups);
		for (let day = 1; day <= 31; day++) fs.writeFileSync(path.join(backups, `invoiceos-2020-01-${String(day).padStart(2, '0')}.db`), '');
		fs.writeFileSync(path.join(backups, 'moja-kopia.db'), '');
		getDb();
		const names = fs.readdirSync(backups);
		expect(names.filter((name) => name.startsWith('invoiceos-'))).toHaveLength(30);
		expect(names).toContain('moja-kopia.db');
		expect(names).not.toContain('invoiceos-2020-01-01.db');
	});

	test('uses the local calendar day', () => {
		expect(todayISO(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01');
	});

	test('finds customers without regard to case or accents', () => {
		createCustomer({ ...customerInput, name: 'Štúdio Ľalia' });
		for (const search of ['štúdio', 'studio', 'ĽALIA']) expect(listCustomers({ search })).toHaveLength(1);
	});

	test('shows totals on a draft before it is issued', () => {
		const customer = createCustomer(customerInput);
		expect(createInvoice({ ...base, customerId: customer.id }).totals.totalCents).toBe(12_300);
	});

	test('taking back a payment reopens the invoice', () => {
		const customer = createCustomer(customerInput);
		const invoice = issueInvoice(createInvoice({ ...base, customerId: customer.id }).id)!;
		addPayment(invoice.id, { amountCents: 12_300, date: '2026-07-06', note: '' });
		expect(getInvoice(invoice.id)?.status).toBe('paid');
		deletePayment(invoice.id, listPayments(invoice.id)[0].id);
		expect(getInvoice(invoice.id)).toMatchObject({ status: 'issued', paidCents: 0 });
	});

	test('dashboard never adds different currencies together', () => {
		const customer = createCustomer(customerInput);
		issueInvoice(createInvoice({ ...base, customerId: customer.id }).id);
		issueInvoice(createInvoice({ ...base, customerId: customer.id, currency: 'CZK' }).id);
		expect(getDashboardStats('2026-07-05', 'EUR')).toMatchObject({ unpaidCents: 12_300, hasOtherCurrencies: true });
	});

	test('an accepted quote can still become an invoice', () => {
		const customer = createCustomer(customerInput);
		const quote = issueQuote(createQuote({ ...base, customerId: customer.id, validUntil: '2026-07-19' }).id)!;
		setQuoteStatus(quote.id, 'accepted');
		expect(convertQuoteToInvoice(quote.id).status).toBe('draft');
	});
});
