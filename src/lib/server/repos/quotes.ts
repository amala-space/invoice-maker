import { calcTotals } from '$lib/domain/invoice-calc';
import { nextInvoiceNumber } from '$lib/domain/numbering';
import type {
	CustomerDetails,
	InvoiceTotals,
	LineItem,
	Quote,
	QuoteStatus,
	VatMode
} from '$lib/domain/types';
import { nanoid } from 'nanoid';
import { getDb, nowISO, todayISO } from '../db';
import { getCustomer } from './customers';
import { createInvoice, type InvoiceInput } from './invoices';
import { getCompany, getInvoiceDefaults, getQuoteDefaults } from './settings';

interface QuoteRow {
	id: string;
	number: string | null;
	status: QuoteStatus;
	customer_id: string | null;
	customer_snapshot: string | null;
	supplier_snapshot: string | null;
	currency: string;
	issue_date: string;
	valid_until: string;
	vat_mode: VatMode;
	items: string;
	note: string;
	totals: string;
	converted_invoice_id: string | null;
	created_at: string;
	updated_at: string;
}

export interface QuoteInput {
	customerId: string | null;
	customerSnapshot?: CustomerDetails | null;
	currency: string;
	issueDate: string;
	validUntil: string;
	vatMode: VatMode;
	items: LineItem[];
	note: string;
}

function parseJson<T>(value: string | null, fallback: T): T {
	return value ? (JSON.parse(value) as T) : fallback;
}

function toQuote(row: QuoteRow): Quote {
	return {
		id: row.id,
		number: row.number,
		status: row.status,
		customerId: row.customer_id,
		customerSnapshot: parseJson(row.customer_snapshot, null),
		supplierSnapshot: parseJson(row.supplier_snapshot, null),
		currency: row.currency,
		issueDate: row.issue_date,
		validUntil: row.valid_until,
		vatMode: row.vat_mode,
		items: parseJson(row.items, []),
		note: row.note,
		totals: parseJson<InvoiceTotals>(row.totals, {
			subtotalCents: 0,
			vatCents: 0,
			totalCents: 0,
			recap: []
		}),
		convertedInvoiceId: row.converted_invoice_id,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

function requireCustomer(input: QuoteInput): void {
	if (input.customerId && !getCustomer(input.customerId)) throw new Error('Customer not found');
	if (!input.customerId && !input.customerSnapshot?.name.trim()) {
		throw new Error('Customer or customer snapshot is required');
	}
}

export function createQuote(input: QuoteInput): Quote {
	requireCustomer(input);
	const id = nanoid();
	const now = nowISO();
	getDb()
		.prepare(
			`INSERT INTO quotes
			(id, customer_id, customer_snapshot, currency, issue_date, valid_until, vat_mode, items, note, totals, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			id,
			input.customerId,
			input.customerSnapshot ? JSON.stringify(input.customerSnapshot) : null,
			input.currency,
			input.issueDate,
			input.validUntil,
			input.vatMode,
			JSON.stringify(input.items),
			input.note,
			JSON.stringify(calcTotals(input.items, input.vatMode)),
			now,
			now
		);
	return getQuote(id)!;
}

export function getQuote(id: string): Quote | null {
	const row = getDb().prepare('SELECT * FROM quotes WHERE id = ?').get(id) as QuoteRow | undefined;
	return row ? toQuote(row) : null;
}

export function listQuotes(): Quote[] {
	return (getDb().prepare('SELECT * FROM quotes ORDER BY created_at DESC').all() as QuoteRow[]).map(toQuote);
}

export function updateQuote(id: string, input: QuoteInput): Quote | null {
	const quote = getQuote(id);
	if (!quote) return null;
	if (quote.status !== 'draft') throw new Error('Only a draft quote can be updated');
	requireCustomer(input);
	getDb()
		.prepare(
			`UPDATE quotes SET customer_id = ?, customer_snapshot = ?, currency = ?, issue_date = ?, valid_until = ?,
			vat_mode = ?, items = ?, note = ?, totals = ?, updated_at = ? WHERE id = ? AND status = 'draft'`
		)
		.run(
			input.customerId,
			input.customerSnapshot ? JSON.stringify(input.customerSnapshot) : null,
			input.currency,
			input.issueDate,
			input.validUntil,
			input.vatMode,
			JSON.stringify(input.items),
			input.note,
			JSON.stringify(calcTotals(input.items, input.vatMode)),
			nowISO(),
			id
		);
	return getQuote(id);
}

export function deleteQuote(id: string): void {
	const quote = getQuote(id);
	if (!quote) return;
	if (quote.status !== 'draft') throw new Error('Only a draft quote can be deleted');
	getDb().prepare('DELETE FROM quotes WHERE id = ?').run(id);
}

export function quoteNumberExists(number: string): boolean {
	return Boolean(getDb().prepare('SELECT 1 FROM quotes WHERE number = ?').get(number.trim()));
}

export function issueQuote(id: string): Quote | null {
	const database = getDb();
	return database.transaction(() => {
		const quote = getQuote(id);
		if (!quote || quote.status !== 'draft') return quote;
		const customer = quote.customerId ? getCustomer(quote.customerId) : quote.customerSnapshot;
		if (!customer) throw new Error('Customer not found');
		const year = Number(quote.issueDate.slice(0, 4));
		if (!Number.isInteger(year) || year < 2000) throw new Error('Issue date is required');
		const existing = database
			.prepare('SELECT number FROM quotes WHERE number IS NOT NULL')
			.all()
			.map((row) => (row as { number: string }).number);
		const number = nextInvoiceNumber(getQuoteDefaults().numberingScheme, year, existing);
		database
			.prepare(
				`UPDATE quotes SET number = ?, status = 'issued', customer_snapshot = ?, supplier_snapshot = ?,
				 totals = ?, updated_at = ? WHERE id = ? AND status = 'draft'`
			)
			.run(
				number,
				JSON.stringify(customer),
				JSON.stringify(getCompany()),
				JSON.stringify(calcTotals(quote.items, quote.vatMode)),
				nowISO(),
				id
			);
		return getQuote(id);
	})();
}

export function setQuoteStatus(
	id: string,
	status: Extract<QuoteStatus, 'accepted' | 'rejected' | 'expired'>
): Quote | null {
	const quote = getQuote(id);
	if (!quote) return null;
	if (quote.status !== 'issued') throw new Error('Only an issued quote can change status');
	getDb().prepare(`UPDATE quotes SET status = ?, updated_at = ? WHERE id = ? AND status = 'issued'`).run(status, nowISO(), id);
	return getQuote(id);
}

function addDays(date: string, days: number): string {
	const value = new Date(`${date}T12:00:00Z`);
	value.setUTCDate(value.getUTCDate() + days);
	return value.toISOString().slice(0, 10);
}

export function convertQuoteToInvoice(id: string) {
	const database = getDb();
	return database.transaction(() => {
		const quote = getQuote(id);
		if (!quote) throw new Error('Quote not found');
		if (quote.status !== 'issued' && quote.status !== 'accepted') {
			throw new Error('Only an issued or accepted quote can be converted');
		}
		if (quote.convertedInvoiceId) throw new Error('Quote already converted');
		const today = todayISO();
		const defaults = getInvoiceDefaults();
		const input: InvoiceInput = {
			customerId: quote.customerId,
			customerSnapshot: quote.customerId ? null : quote.customerSnapshot,
			currency: quote.currency,
			issueDate: today,
			dueDate: addDays(today, defaults.dueDays),
			deliveryDate: today,
			vatMode: quote.vatMode,
			items: quote.items,
			note: quote.note
		};
		const invoice = createInvoice(input);
		database
			.prepare(`UPDATE quotes SET converted_invoice_id = ?, updated_at = ? WHERE id = ? AND converted_invoice_id IS NULL`)
			.run(invoice.id, nowISO(), id);
		return invoice;
	})();
}
