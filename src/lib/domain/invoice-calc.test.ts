import { describe, expect, it } from 'vitest';
import { calcLineNetCents, calcTotals } from './invoice-calc';
import type { LineItem } from './types';

const item = (over: Partial<LineItem> = {}): LineItem => ({
	description: 'Work',
	quantity: 1,
	unit: 'ks',
	unitPriceCents: 10000,
	vatRate: 23,
	discountPct: 0,
	...over
});

describe('calcLineNetCents', () => {
	it('multiplies quantity by unit price', () => {
		expect(calcLineNetCents(item({ quantity: 3, unitPriceCents: 2500 }))).toBe(7500);
	});

	it('applies percentage discount', () => {
		expect(calcLineNetCents(item({ unitPriceCents: 10000, discountPct: 10 }))).toBe(9000);
	});

	it('rounds half-up per line (1.5h × 33.33 = 50.00)', () => {
		expect(calcLineNetCents(item({ quantity: 1.5, unitPriceCents: 3333 }))).toBe(5000);
	});
});

describe('calcTotals — vat mode', () => {
	it('computes VAT recap grouped by rate', () => {
		const totals = calcTotals(
			[
				item({ unitPriceCents: 10000, vatRate: 23 }),
				item({ unitPriceCents: 20000, vatRate: 23 }),
				item({ unitPriceCents: 5000, vatRate: 5 })
			],
			'vat'
		);
		expect(totals.subtotalCents).toBe(35000);
		expect(totals.recap).toEqual([
			{ rate: 5, baseCents: 5000, vatCents: 250, totalCents: 5250 },
			{ rate: 23, baseCents: 30000, vatCents: 6900, totalCents: 36900 }
		]);
		expect(totals.vatCents).toBe(7150);
		expect(totals.totalCents).toBe(42150);
	});

	it('computes VAT once per rate group, not per line (rounding)', () => {
		// two lines of 0.105 € at 23%: per-line VAT would be 2+2=4 cents, per-group round(21*0.23)=5
		const totals = calcTotals(
			[item({ unitPriceCents: 10.5 as unknown as number, quantity: 1 }), item({ unitPriceCents: 10.5 as unknown as number })],
			'vat'
		);
		expect(totals.subtotalCents).toBe(22); // 11 + 11 (per-line half-up)
		expect(totals.recap[0].vatCents).toBe(5);
	});
});

describe('calcTotals — non_vat mode', () => {
	it('charges no VAT and produces empty recap', () => {
		const totals = calcTotals([item({ unitPriceCents: 10000 })], 'non_vat');
		expect(totals).toEqual({ subtotalCents: 10000, vatCents: 0, totalCents: 10000, recap: [] });
	});
});

describe('calcTotals — reverse_charge mode', () => {
	it('lists bases in recap but charges zero VAT', () => {
		const totals = calcTotals([item({ unitPriceCents: 10000, vatRate: 23 })], 'reverse_charge');
		expect(totals.vatCents).toBe(0);
		expect(totals.totalCents).toBe(10000);
		expect(totals.recap).toEqual([{ rate: 23, baseCents: 10000, vatCents: 0, totalCents: 10000 }]);
	});
});

describe('calcTotals — edge cases', () => {
	it('empty invoice totals zero', () => {
		expect(calcTotals([], 'vat')).toEqual({ subtotalCents: 0, vatCents: 0, totalCents: 0, recap: [] });
	});

	it('100% discount zeroes a line', () => {
		const totals = calcTotals([item({ discountPct: 100 })], 'vat');
		expect(totals.totalCents).toBe(0);
	});
});
