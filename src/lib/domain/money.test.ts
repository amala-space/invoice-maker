import { describe, expect, it } from 'vitest';
import { formatCents, roundHalfUp } from './money';

describe('roundHalfUp', () => {
	it('rounds .5 up', () => {
		expect(roundHalfUp(0.5)).toBe(1);
		expect(roundHalfUp(1.5)).toBe(2);
		expect(roundHalfUp(2.4)).toBe(2);
	});

	it('rounds negative .5 away from zero (commercial rounding)', () => {
		expect(roundHalfUp(-0.5)).toBe(-1);
	});

	it('handles float artifacts (e.g. 104.99999999)', () => {
		expect(roundHalfUp(104.99999999999999)).toBe(105);
	});
});

describe('formatCents', () => {
	it('formats EUR with sk-SK locale', () => {
		expect(formatCents(123456, 'EUR')).toMatch(/1\s?234,56\s?€/u);
	});

	it('formats zero', () => {
		expect(formatCents(0, 'EUR')).toMatch(/0,00\s?€/u);
	});

	it('formats negative amounts', () => {
		expect(formatCents(-500, 'EUR')).toMatch(/-5,00\s?€/u);
	});

	it('shows a dash when there is no amount', () => {
		for (const value of [undefined, null, NaN]) expect(formatCents(value, 'EUR')).toBe('–');
	});
});
