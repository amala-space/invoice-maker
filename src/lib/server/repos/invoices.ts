import { calcTotals } from '$lib/domain/invoice-calc';
import { nextInvoiceNumber, variableSymbolFrom } from '$lib/domain/numbering';
import type { CustomerDetails, Invoice, InvoiceTotals, LineItem, VatMode } from '$lib/domain/types';
import { nanoid } from 'nanoid';
import { getDb, nowISO } from '../db';
import { getCustomer } from './customers';
import { getCompany, getInvoiceDefaults } from './settings';

interface InvoiceRow {
	id: string;
	number: string | null;
	status: Invoice['status'];
	customer_id: string | null;
	customer_snapshot: string | null;
	supplier_snapshot: string | null;
	currency: string;
	issue_date: string;
	due_date: string;
	delivery_date: string;
	vat_mode: VatMode;
	items: string;
	note: string;
	variable_symbol: string;
	totals: string;
	paid_cents: number;
	created_at: string;
	updated_at: string;
}

export interface InvoiceInput {
	customerId: string | null;
	customerSnapshot?: CustomerDetails | null;
	currency: string;
	issueDate: string;
	dueDate: string;
	deliveryDate: string;
	vatMode: VatMode;
	items: LineItem[];
	note: string;
}

function parseJson<T>(value: string | null, fallback: T): T {
	return value ? (JSON.parse(value) as T) : fallback;
}

function toInvoice(row: InvoiceRow): Invoice {
	return {
		id: row.id,
		number: row.number,
		status: row.status,
		customerId: row.customer_id,
		customerSnapshot: parseJson(row.customer_snapshot, null),
		supplierSnapshot: parseJson(row.supplier_snapshot, null),
		currency: row.currency,
		issueDate: row.issue_date,
		dueDate: row.due_date,
		deliveryDate: row.delivery_date,
		vatMode: row.vat_mode,
		items: parseJson(row.items, []),
		note: row.note,
		variableSymbol: row.variable_symbol,
		totals: parseJson<InvoiceTotals>(row.totals, {
			subtotalCents: 0,
			vatCents: 0,
			totalCents: 0,
			recap: []
		}),
		paidCents: row.paid_cents,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

export function createInvoice(input: InvoiceInput): Invoice {
	if (input.customerId && !getCustomer(input.customerId)) throw new Error('Customer not found');
	if (!input.customerId && !input.customerSnapshot?.name.trim()) {
		throw new Error('Customer or customer snapshot is required');
	}
	const id = nanoid();
	const now = nowISO();
	getDb()
		.prepare(
			`INSERT INTO invoices
			(id, customer_id, customer_snapshot, currency, issue_date, due_date, delivery_date, vat_mode, items, note, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			id,
			input.customerId,
			input.customerSnapshot ? JSON.stringify(input.customerSnapshot) : null,
			input.currency,
			input.issueDate,
			input.dueDate,
			input.deliveryDate,
			input.vatMode,
			JSON.stringify(input.items),
			input.note,
			now,
			now
		);
	return getInvoice(id)!;
}

export function getInvoice(id: string): Invoice | null {
	const row = getDb().prepare('SELECT * FROM invoices WHERE id = ?').get(id) as InvoiceRow | undefined;
	return row ? toInvoice(row) : null;
}

export function listInvoices(): Invoice[] {
	return (getDb().prepare('SELECT * FROM invoices ORDER BY created_at DESC').all() as InvoiceRow[]).map(
		toInvoice
	);
}

export interface DashboardStats {
	unpaidCents: number;
	overdueCents: number;
	overdueCount: number;
	revenueMonthCents: number;
	revenueYearCents: number;
	recentInvoices: Invoice[];
	topCustomers: Array<{ name: string; totalCents: number; invoiceCount: number }>;
}

export function getDashboardStats(today: string): DashboardStats {
	const database = getDb();
	const amounts = database
		.prepare(
			`SELECT
			 COALESCE(SUM(CASE WHEN status <> 'draft' THEN MAX(json_extract(totals, '$.totalCents') - paid_cents, 0) ELSE 0 END), 0) unpaid_cents,
			 COALESCE(SUM(CASE WHEN status = 'issued' AND due_date < ? THEN MAX(json_extract(totals, '$.totalCents') - paid_cents, 0) ELSE 0 END), 0) overdue_cents,
			 COALESCE(SUM(CASE WHEN status = 'issued' AND due_date < ? AND json_extract(totals, '$.totalCents') > paid_cents THEN 1 ELSE 0 END), 0) overdue_count,
			 COALESCE(SUM(CASE WHEN status <> 'draft' AND substr(issue_date, 1, 7) = substr(?, 1, 7) THEN json_extract(totals, '$.totalCents') ELSE 0 END), 0) revenue_month_cents,
			 COALESCE(SUM(CASE WHEN status <> 'draft' AND substr(issue_date, 1, 4) = substr(?, 1, 4) THEN json_extract(totals, '$.totalCents') ELSE 0 END), 0) revenue_year_cents
			 FROM invoices`
		)
		.get(today, today, today, today) as {
		unpaid_cents: number;
		overdue_cents: number;
		overdue_count: number;
		revenue_month_cents: number;
		revenue_year_cents: number;
	};
	const recentInvoices = (
		database.prepare('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 5').all() as InvoiceRow[]
	).map(toInvoice);
	const topCustomers = database
		.prepare(
			`SELECT COALESCE(json_extract(customer_snapshot, '$.name'), 'Neznámy zákazník') name,
			 SUM(json_extract(totals, '$.totalCents')) total_cents, COUNT(*) invoice_count
			 FROM invoices WHERE status <> 'draft'
			 GROUP BY name ORDER BY total_cents DESC LIMIT 5`
		)
		.all()
		.map((row) => {
			const value = row as { name: string; total_cents: number; invoice_count: number };
			return { name: value.name, totalCents: value.total_cents, invoiceCount: value.invoice_count };
		});
	return {
		unpaidCents: amounts.unpaid_cents,
		overdueCents: amounts.overdue_cents,
		overdueCount: amounts.overdue_count,
		revenueMonthCents: amounts.revenue_month_cents,
		revenueYearCents: amounts.revenue_year_cents,
		recentInvoices,
		topCustomers
	};
}

export function updateInvoice(id: string, input: InvoiceInput): Invoice | null {
	const invoice = getInvoice(id);
	if (!invoice) return null;
	if (invoice.status !== 'draft') throw new Error('Only a draft invoice can be updated');
	if (input.customerId && !getCustomer(input.customerId)) throw new Error('Customer not found');
	if (!input.customerId && !input.customerSnapshot?.name.trim()) throw new Error('Customer snapshot is required');
	getDb()
		.prepare(
			`UPDATE invoices SET customer_id = ?, customer_snapshot = ?, currency = ?, issue_date = ?, due_date = ?, delivery_date = ?,
			 vat_mode = ?, items = ?, note = ?, updated_at = ? WHERE id = ? AND status = 'draft'`
		)
		.run(
			input.customerId,
			input.customerSnapshot ? JSON.stringify(input.customerSnapshot) : null,
			input.currency,
			input.issueDate,
			input.dueDate,
			input.deliveryDate,
			input.vatMode,
			JSON.stringify(input.items),
			input.note,
			nowISO(),
			id
		);
	return getInvoice(id);
}

export function deleteInvoice(id: string): void {
	const invoice = getInvoice(id);
	if (!invoice) return;
	if (invoice.status !== 'draft') throw new Error('Only a draft invoice can be deleted');
	getDb().prepare('DELETE FROM invoices WHERE id = ?').run(id);
}

export function issueInvoice(id: string): Invoice | null {
	const database = getDb();
	return database.transaction(() => {
		const invoice = getInvoice(id);
		if (!invoice) return null;
		if (invoice.status !== 'draft') return invoice;
		const customer = invoice.customerId ? getCustomer(invoice.customerId) : invoice.customerSnapshot;
		if (!customer) throw new Error('Customer not found');
		const year = Number(invoice.issueDate.slice(0, 4));
		if (!Number.isInteger(year)) throw new Error('Issue date is required');
		const scheme = getInvoiceDefaults().numberingScheme;
		const existing = database
			.prepare('SELECT number FROM invoices WHERE number IS NOT NULL')
			.all()
			.map((row) => (row as { number: string }).number);
		const number = nextInvoiceNumber(scheme, year, existing);
		const totals = calcTotals(invoice.items, invoice.vatMode);
		database
			.prepare(
				`UPDATE invoices SET number = ?, status = 'issued', customer_snapshot = ?, supplier_snapshot = ?,
				 totals = ?, variable_symbol = ?, updated_at = ? WHERE id = ? AND status = 'draft'`
			)
			.run(
				number,
				JSON.stringify(customer),
				JSON.stringify(getCompany()),
				JSON.stringify(totals),
				variableSymbolFrom(number),
				nowISO(),
				id
			);
		return getInvoice(id);
	})();
}

export function addPayment(
	invoiceId: string,
	input: { amountCents: number; date: string; note: string }
): void {
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		throw new Error('Payment amount must be a positive number of cents');
	}
	const database = getDb();
	database.transaction(() => {
		const invoice = getInvoice(invoiceId);
		if (!invoice || invoice.status === 'draft') throw new Error('Issued invoice not found');
		database
			.prepare('INSERT INTO payments (id, invoice_id, amount_cents, date, note) VALUES (?, ?, ?, ?, ?)')
			.run(nanoid(), invoiceId, input.amountCents, input.date, input.note);
		const paidCents = (
			database
				.prepare('SELECT COALESCE(SUM(amount_cents), 0) total FROM payments WHERE invoice_id = ?')
				.get(invoiceId) as { total: number }
		).total;
		database
			.prepare('UPDATE invoices SET paid_cents = ?, status = ?, updated_at = ? WHERE id = ?')
			.run(
				paidCents,
				paidCents >= invoice.totals.totalCents ? 'paid' : 'issued',
				nowISO(),
				invoiceId
			);
	})();
}
