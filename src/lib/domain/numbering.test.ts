import { describe, expect, it } from 'vitest';
import {
	formatInvoiceNumber,
	nextInvoiceNumber,
	parseSequenceStart,
	variableSymbolFrom
} from './numbering';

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

describe('parseSequenceStart', () => {
	it('reads a full number in the scheme', () => {
		expect(parseSequenceStart('YYYY####', 2026, '2026006')).toBe(6);
		expect(parseSequenceStart('FA-YYYY/###', 2026, 'FA-2026/006')).toBe(6);
	});

	it('reads a bare sequence', () => {
		expect(parseSequenceStart('YYYY####', 2026, '6')).toBe(6);
		expect(parseSequenceStart('YYYY####', 2026, ' 42 ')).toBe(42);
	});

	it('ignores empty input and full numbers from another year', () => {
		expect(parseSequenceStart('YYYY####', 2026, '')).toBeNull();
		expect(parseSequenceStart('YYYY####', 2026, '2025006')).toBeNull();
	});

	it('rejects input that fits neither form', () => {
		expect(parseSequenceStart('YYYY####', 2026, 'FA-2026/006')).toBeNull();
		expect(parseSequenceStart('YYYY####', 2026, 'abc')).toBeNull();
		expect(parseSequenceStart('YYYY####', 2026, '0')).toBeNull();
	});
});

describe('nextInvoiceNumber with a custom start', () => {
	it('starts at the requested sequence when nothing is issued yet', () => {
		expect(nextInvoiceNumber('YYYY####', 2026, [], 6)).toBe('20260006');
	});

	it('keeps ascending when existing numbers are already past the start', () => {
		expect(nextInvoiceNumber('YYYY####', 2026, ['20260009'], 6)).toBe('20260010');
	});

	it('applies the start again in a year with no numbers yet', () => {
		expect(nextInvoiceNumber('YYYY####', 2027, ['20260009'], 6)).toBe('20270006');
	});
});

describe('variableSymbolFrom', () => {
	it('keeps digits only, max 10 chars', () => {
		expect(variableSymbolFrom('FA-2026/042')).toBe('2026042');
		expect(variableSymbolFrom('202600011122334455')).toBe('2026000111');
	});
});
