import { calcTotals, storedTotals } from '$lib/domain/invoice-calc';
import { nextInvoiceNumber, parseSequenceStart, variableSymbolFrom } from '$lib/domain/numbering';
import type { CustomerDetails, Invoice, LineItem, Payment, VatMode } from '$lib/domain/types';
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
	bilingual: number;
	show_payment_qr: number;
	show_register: number;
	variable_symbol: string;
	totals: string;
	paid_cents: number;
	corrects_invoice_id: string | null;
	cancelled_at: string;
	cancel_reason: string;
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
	/** Slovak-only print by default; true renders Slovak / English labels */
	bilingual?: boolean;
	/** PAY by square QR is printed unless explicitly turned off */
	showPaymentQr?: boolean;
	/** The supplier's register / zápis text is printed unless explicitly turned off */
	showRegister?: boolean;
	/** Set to make this invoice an opravná faktúra correcting another one. */
	correctsInvoiceId?: string | null;
}

function parseJson<T>(value: string | null, fallback: T): T {
	return value ? (JSON.parse(value) as T) : fallback;
}

function toInvoice(row: InvoiceRow): Invoice {
	const items = parseJson<LineItem[]>(row.items, []);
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
		items,
		note: row.note,
		bilingual: row.bilingual === 1,
		showPaymentQr: row.show_payment_qr === 1,
		showRegister: row.show_register === 1,
		variableSymbol: row.variable_symbol,
		// Totals are frozen when issued; a draft has none stored yet.
		totals:
			row.status === 'draft'
				? calcTotals(items, row.vat_mode)
				: storedTotals(row.totals, items, row.vat_mode),
		paidCents: row.paid_cents,
		correctsInvoiceId: row.corrects_invoice_id,
		cancelledAt: row.cancelled_at,
		cancelReason: row.cancel_reason,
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
			(id, customer_id, customer_snapshot, currency, issue_date, due_date, delivery_date, vat_mode, items, note, bilingual, show_payment_qr, show_register, corrects_invoice_id, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
			input.bilingual ? 1 : 0,
			input.showPaymentQr === false ? 0 : 1,
			input.showRegister === false ? 0 : 1,
			input.correctsInvoiceId ?? null,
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
	currency: string;
	/** Some issued invoices use another currency and are left out of the sums. */
	hasOtherCurrencies: boolean;
}

/** Amounts cover one currency only; adding EUR to CZK would produce a meaningless sum. */
export function getDashboardStats(today: string, currency = 'EUR'): DashboardStats {
	const database = getDb();
	const amounts = database
		.prepare(
			// Cancelled invoices count for nothing. Credit notes keep their negative sign in the
			// owed/revenue sums, but stay out of the overdue figures — a credit is not a receivable.
			`SELECT
			 COALESCE(SUM(CASE WHEN counts THEN
				 CASE WHEN is_credit THEN owed ELSE MAX(owed, 0) END ELSE 0 END), 0) unpaid_cents,
			 COALESCE(SUM(CASE WHEN counts AND status = 'issued' AND due_date < ? AND NOT is_credit THEN MAX(owed, 0) ELSE 0 END), 0) overdue_cents,
			 COALESCE(SUM(CASE WHEN counts AND status = 'issued' AND due_date < ? AND NOT is_credit AND owed > 0 THEN 1 ELSE 0 END), 0) overdue_count,
			 COALESCE(SUM(CASE WHEN counts AND substr(issue_date, 1, 7) = substr(?, 1, 7) THEN total ELSE 0 END), 0) revenue_month_cents,
			 COALESCE(SUM(CASE WHEN counts AND substr(issue_date, 1, 4) = substr(?, 1, 4) THEN total ELSE 0 END), 0) revenue_year_cents
			 FROM (SELECT status, due_date, issue_date,
				 status NOT IN ('draft', 'cancelled') counts,
				 corrects_invoice_id IS NOT NULL is_credit,
				 json_extract(totals, '$.totalCents') total,
				 json_extract(totals, '$.totalCents') - paid_cents owed
				 FROM invoices WHERE currency = ?)`
		)
		.get(today, today, today, today, currency) as {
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
			 FROM invoices WHERE status NOT IN ('draft', 'cancelled') AND currency = ?
			 GROUP BY name ORDER BY total_cents DESC LIMIT 5`
		)
		.all(currency)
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
		topCustomers,
		currency,
		hasOtherCurrencies: Boolean(
			database
				.prepare(`SELECT 1 FROM invoices WHERE status NOT IN ('draft', 'cancelled') AND currency <> ? LIMIT 1`)
				.get(currency)
		)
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
			 vat_mode = ?, items = ?, note = ?, bilingual = ?, show_payment_qr = ?, show_register = ?, updated_at = ? WHERE id = ? AND status = 'draft'`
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
			input.bilingual ? 1 : 0,
			input.showPaymentQr === false ? 0 : 1,
			input.showRegister === false ? 0 : 1,
			nowISO(),
			id
		);
	return getInvoice(id);
}

/**
 * Drafts delete freely. An issued invoice needs `allowIssued`, and is refused while another
 * record points at it — a credit note or a converted quote would be left dangling.
 * Deleting frees the number for reuse; storno is the way to void a document and keep it.
 */
export function deleteInvoice(id: string, options: { allowIssued?: boolean } = {}): void {
	const database = getDb();
	const invoice = getInvoice(id);
	if (!invoice) return;
	if (invoice.status !== 'draft' && !options.allowIssued) {
		throw new Error('Only a draft invoice can be deleted');
	}
	if (listCorrections(id).length) {
		throw new Error('An invoice with a corrective invoice cannot be deleted');
	}
	const quote = database
		.prepare('SELECT number FROM quotes WHERE converted_invoice_id = ?')
		.get(id) as { number: string | null } | undefined;
	if (quote) throw new Error(`Invoice was created from quote ${quote.number ?? ''}`.trim());
	database.prepare('DELETE FROM invoices WHERE id = ?').run(id);
}

/**
 * Storno: voids an issued invoice while keeping its number reserved forever.
 * The document stays readable and printable — it is an accounting record, not a mistake to erase.
 */
export function cancelInvoice(id: string, reason: string): Invoice | null {
	const invoice = getInvoice(id);
	if (!invoice) return null;
	if (invoice.status === 'draft') throw new Error('A draft is deleted, not cancelled');
	if (invoice.status === 'cancelled') return invoice;
	getDb()
		.prepare(
			`UPDATE invoices SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ?
			 WHERE id = ? AND status <> 'draft'`
		)
		.run(nowISO(), reason.trim(), nowISO(), id);
	return getInvoice(id);
}

/**
 * Opravná faktúra (credit note): a fresh draft that mirrors `originalId` with negated prices,
 * so issuing it books the correction under its own number. Edit the draft for a partial credit.
 */
export function createCorrectiveInvoice(originalId: string, today: string): Invoice {
	const original = getInvoice(originalId);
	if (!original) throw new Error('Original invoice not found');
	if (original.status === 'draft') throw new Error('Only an issued invoice can be corrected');
	if (original.correctsInvoiceId) throw new Error('A corrective invoice cannot be corrected again');
	const dueDays = getInvoiceDefaults().dueDays;
	const due = new Date(`${today}T12:00:00Z`);
	due.setUTCDate(due.getUTCDate() + dueDays);
	return createInvoice({
		customerId: original.customerId,
		customerSnapshot: original.customerId ? null : original.customerSnapshot,
		currency: original.currency,
		issueDate: today,
		deliveryDate: original.deliveryDate,
		dueDate: due.toISOString().slice(0, 10),
		vatMode: original.vatMode,
		items: original.items.map((item) => ({ ...item, unitPriceCents: -item.unitPriceCents })),
		note: `Opravná faktúra k faktúre ${original.number}.`,
		bilingual: original.bilingual,
		showPaymentQr: false,
		showRegister: original.showRegister,
		correctsInvoiceId: original.id
	});
}

/** Corrective invoices pointing at `invoiceId`, newest first. */
export function listCorrections(invoiceId: string): Invoice[] {
	return (
		getDb()
			.prepare('SELECT * FROM invoices WHERE corrects_invoice_id = ? ORDER BY created_at DESC')
			.all(invoiceId) as InvoiceRow[]
	).map(toInvoice);
}

/** True when the number is already taken — the caller can warn before the UNIQUE constraint bites. */
export function invoiceNumberExists(number: string): boolean {
	return Boolean(
		getDb().prepare('SELECT 1 FROM invoices WHERE number = ?').get(number.trim())
	);
}

/** Number the scheme would hand out for `year` right now — shown as a hint before issuing. */
export function previewInvoiceNumber(year: number): string {
	const defaults = getInvoiceDefaults();
	const existing = getDb()
		.prepare('SELECT number FROM invoices WHERE number IS NOT NULL')
		.all()
		.map((row) => (row as { number: string }).number);
	const startSeq = parseSequenceStart(defaults.numberingScheme, year, defaults.numberingStart) ?? 1;
	return nextInvoiceNumber(defaults.numberingScheme, year, existing, startSeq);
}

/** `customNumber` overrides the scheme for this one invoice; it must still be unique. */
export function issueInvoice(id: string, customNumber?: string): Invoice | null {
	const database = getDb();
	return database.transaction(() => {
		const invoice = getInvoice(id);
		if (!invoice) return null;
		if (invoice.status !== 'draft') return invoice;
		const customer = invoice.customerId ? getCustomer(invoice.customerId) : invoice.customerSnapshot;
		if (!customer) throw new Error('Customer not found');
		const year = Number(invoice.issueDate.slice(0, 4));
		if (!Number.isInteger(year) || year < 2000) throw new Error('Issue date is required');
		const defaults = getInvoiceDefaults();
		const scheme = defaults.numberingScheme;
		const existing = database
			.prepare('SELECT number FROM invoices WHERE number IS NOT NULL')
			.all()
			.map((row) => (row as { number: string }).number);
		const startSeq = parseSequenceStart(scheme, year, defaults.numberingStart) ?? 1;
		const wanted = customNumber?.trim();
		if (wanted && existing.includes(wanted)) throw new Error('Invoice number is already used');
		const number = wanted || nextInvoiceNumber(scheme, year, existing, startSeq);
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
		if (invoice.status === 'cancelled') throw new Error('A cancelled invoice cannot be paid');
		if (invoice.correctsInvoiceId) throw new Error('A corrective invoice does not take payments');
		database
			.prepare('INSERT INTO payments (id, invoice_id, amount_cents, date, note) VALUES (?, ?, ?, ?, ?)')
			.run(nanoid(), invoiceId, input.amountCents, input.date, input.note);
		refreshPaidState(invoice);
	})();
}

function refreshPaidState(invoice: Invoice): void {
	const database = getDb();
	const paidCents = (
		database
			.prepare('SELECT COALESCE(SUM(amount_cents), 0) total FROM payments WHERE invoice_id = ?')
			.get(invoice.id) as { total: number }
	).total;
	database
		.prepare('UPDATE invoices SET paid_cents = ?, status = ?, updated_at = ? WHERE id = ?')
		.run(paidCents, paidCents >= invoice.totals.totalCents ? 'paid' : 'issued', nowISO(), invoice.id);
}

export function listPayments(invoiceId: string): Payment[] {
	return (
		getDb()
			.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY date, rowid')
			.all(invoiceId) as Array<{ id: string; invoice_id: string; amount_cents: number; date: string; note: string }>
	).map((row) => ({
		id: row.id, invoiceId: row.invoice_id, amountCents: row.amount_cents, date: row.date, note: row.note
	}));
}

/** Takes back a payment recorded by mistake and reopens the invoice when it is no longer covered. */
export function deletePayment(invoiceId: string, paymentId: string): void {
	const database = getDb();
	database.transaction(() => {
		const invoice = getInvoice(invoiceId);
		if (!invoice) throw new Error('Invoice not found');
		if (invoice.status === 'cancelled') throw new Error('Payments of a cancelled invoice cannot change');
		const removed = database
			.prepare('DELETE FROM payments WHERE id = ? AND invoice_id = ?')
			.run(paymentId, invoiceId);
		if (removed.changes) refreshPaidState(invoice);
	})();
}
