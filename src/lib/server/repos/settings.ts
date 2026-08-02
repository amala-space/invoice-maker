import type { CompanyProfile } from '$lib/domain/types';
import { getDb } from '../db';

export interface InvoiceDefaults {
	numberingScheme: string;
	/** Optional floor for the sequence: a full number ("2026006") or a bare sequence ("6"). */
	numberingStart: string;
	dueDays: number;
	currency: string;
	defaultVatRate: number;
	defaultNote: string;
	defaultUnit: string;
	/** Render the InvoiceOS wordmark on print/PDF invoices. */
	showBranding: boolean;
}

export interface QuoteDefaults {
	numberingScheme: string;
	validityDays: number;
}

export const EMPTY_COMPANY: CompanyProfile = {
	name: '',
	ico: '',
	dic: '',
	icDph: '',
	street: '',
	city: '',
	zip: '',
	country: 'SK',
	email: '',
	phone: '',
	iban: '',
	bic: '',
	register: '',
	vatMode: 'non_vat'
};

export const DEFAULT_INVOICE_DEFAULTS: InvoiceDefaults = {
	numberingScheme: 'YYYY####',
	numberingStart: '',
	dueDays: 14,
	currency: 'EUR',
	defaultVatRate: 23,
	defaultNote: '',
	defaultUnit: 'ks',
	showBranding: true
};

export const DEFAULT_QUOTE_DEFAULTS: QuoteDefaults = {
	numberingScheme: 'CP-YYYY/###',
	validityDays: 14
};

function getSetting<T>(key: string, fallback: T): T {
	const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
		| { value: string }
		| undefined;
	return row ? { ...fallback, ...JSON.parse(row.value) } : fallback;
}

function saveSetting(key: string, value: unknown): void {
	getDb()
		.prepare(
			'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
		)
		.run(key, JSON.stringify(value));
}

export function getCompany(): CompanyProfile {
	return getSetting('company', EMPTY_COMPANY);
}

export function saveCompany(company: CompanyProfile): void {
	saveSetting('company', company);
}

export function getInvoiceDefaults(): InvoiceDefaults {
	return getSetting('invoiceDefaults', DEFAULT_INVOICE_DEFAULTS);
}

export function saveInvoiceDefaults(defaults: InvoiceDefaults): void {
	saveSetting('invoiceDefaults', defaults);
}

export function getQuoteDefaults(): QuoteDefaults {
	return getSetting('quoteDefaults', DEFAULT_QUOTE_DEFAULTS);
}

export function saveQuoteDefaults(defaults: QuoteDefaults): void {
	saveSetting('quoteDefaults', defaults);
}
