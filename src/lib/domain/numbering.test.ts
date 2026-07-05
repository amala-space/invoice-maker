import { describe, expect, it } from 'vitest';
import { formatInvoiceNumber, nextInvoiceNumber, variableSymbolFrom } from './numbering';

describe('formatInvoiceNumber', () => {
	it('replaces YYYY with year and #### with zero-padded sequence', () => {
		expect(formatInvoiceNumber('YYYY####', 2026, 7)).toBe('20260007');
	});

	it('supports separators and prefixes', () => {
		expect(formatInvoiceNumber('FA-YYYY/###', 2026, 42)).toBe('FA-2026/042');
	});

	it('supports two-digit year', () => {
		expect(formatInvoiceNumber('YY####', 2026, 1)).toBe('260001');
	});

	it('sequence overflows padding gracefully', () => {
		expect(formatInvoiceNumber('YYYY##', 2026, 123)).toBe('2026123');
	});
});

describe('nextInvoiceNumber', () => {
	it('starts at 1 when no numbers exist for the year', () => {
		expect(nextInvoiceNumber('YYYY####', 2026, [])).toBe('20260001');
	});

	it('increments the highest existing sequence of the same year', () => {
		expect(nextInvoiceNumber('YYYY####', 2026, ['20260001', '20260007', '20250099'])).toBe(
			'20260008'
		);
	});

	it('ignores numbers from other schemes/years it cannot parse', () => {
		expect(nextInvoiceNumber('FA-YYYY/###', 2026, ['FA-2026/010', 'X99'])).toBe('FA-2026/011');
	});
});

describe('variableSymbolFrom', () => {
	it('keeps digits only, max 10 chars', () => {
		expect(variableSymbolFrom('FA-2026/042')).toBe('2026042');
		expect(variableSymbolFrom('202600011122334455')).toBe('2026000111');
	});
});
