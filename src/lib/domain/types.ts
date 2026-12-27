export type VatMode = 'vat' | 'non_vat' | 'reverse_charge';

export interface LineItem {
	description: string;
	quantity: number;
	unit: string;
	/** unit price in cents; net (without VAT) */
	unitPriceCents: number;
	/** VAT rate in percent, e.g. 23 */
	vatRate: number;
	/** discount in percent, 0-100 */
	discountPct: number;
}

export interface VatRecapRow {
	rate: number;
	baseCents: number;
	vatCents: number;
	totalCents: number;
}

export interface InvoiceTotals {
	subtotalCents: number;
	vatCents: number;
	totalCents: number;
	recap: VatRecapRow[];
}

export interface CompanyProfile {
	name: string;
	ico: string;
	dic: string;
	icDph: string;
	street: string;
	city: string;
	zip: string;
	country: string;
	email: string;
	phone: string;
	iban: string;
	bic: string;
	register: string;
	vatMode: VatMode;
	logoPath?: string;
}

export interface CustomerDetails {
	name: string;
	ico: string;
	dic: string;
	icDph: string;
	street: string;
	city: string;
	zip: string;
	country: string;
	email: string;
	phone: string;
	tags: string[];
}

export interface Customer extends CustomerDetails {
	id: string;
	archived: boolean;
	createdAt: string;
	updatedAt: string;
}

/** `cancelled` (storno) keeps the number reserved but voids the document. */
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface Payment {
	id: string;
	invoiceId: string;
	amountCents: number;
	date: string;
	note: string;
}

export interface Invoice {
	id: string;
	number: string | null;
	status: InvoiceStatus;
	customerId: string | null;
	customerSnapshot: CustomerDetails | null;
	supplierSnapshot: CompanyProfile | null;
	currency: string;
	issueDate: string;
	dueDate: string;
	deliveryDate: string;
	vatMode: VatMode;
	items: LineItem[];
	note: string;
	/** print/PDF shows Slovak labels only unless true, then Slovak / English */
	bilingual: boolean;
	/** render the PAY by square QR on this invoice's print/PDF */
	showPaymentQr: boolean;
	/** print the supplier's register / zápis text on this invoice's print/PDF */
	showRegister: boolean;
	variableSymbol: string;
	totals: InvoiceTotals;
	paidCents: number;
	/** Set on an opravná faktúra (credit note): id of the invoice it corrects. */
	correctsInvoiceId: string | null;
	/** Timestamp of the storno, empty while the invoice is valid. */
	cancelledAt: string;
	cancelReason: string;
	createdAt: string;
	updatedAt: string;
}

/** A non-binding commercial quotation, numbered independently from invoices. */
export type QuoteStatus = 'draft' | 'issued' | 'accepted' | 'rejected' | 'expired';

export interface Quote {
	id: string;
	number: string | null;
	status: QuoteStatus;
	customerId: string | null;
	customerSnapshot: CustomerDetails | null;
	supplierSnapshot: CompanyProfile | null;
	currency: string;
	issueDate: string;
	validUntil: string;
	vatMode: VatMode;
	items: LineItem[];
	note: string;
	totals: InvoiceTotals;
	/** The one invoice draft created from this quote, if any. */
	convertedInvoiceId: string | null;
	createdAt: string;
	updatedAt: string;
}
