import { describe, expect, test } from 'vitest';
import { isValidIban, normalizeIban } from './iban';

describe('iban', () => {
	test('normalizes spacing and case', () => {
		expect(normalizeIban(' sk31 1200 0000 1987 4263 7541 ')).toBe('SK3112000000198742637541');
	});

	test('accepts valid IBANs regardless of formatting', () => {
		expect(isValidIban('SK3112000000198742637541')).toBe(true);
		expect(isValidIban('SK31 1200 0000 1987 4263 7541')).toBe(true);
		expect(isValidIban('CZ6508000000192000145399')).toBe(true);
	});

	test('rejects wrong country length, bad checksum, and junk', () => {
		expect(isValidIban('SK200653456789876')).toBe(false);
		expect(isValidIban('SK3112000000198742637542')).toBe(false);
		expect(isValidIban('SK31-1200-0000-1987-4263-7541')).toBe(false);
		expect(isValidIban('12341200000019874263754')).toBe(false);
		expect(isValidIban('')).toBe(false);
	});
});
