import { roundHalfUp } from './money';
import type { InvoiceTotals, LineItem, VatMode, VatRecapRow } from './types';

/** Net line total in cents: qty × unit price − discount, rounded half-up per line. */
export function calcLineNetCents(item: LineItem): number {
	return roundHalfUp(item.quantity * item.unitPriceCents * (1 - item.discountPct / 100));
}

/**
 * Invoice totals with VAT recapitulation grouped by rate.
 * VAT is rounded once per rate group (Slovak rekapitulácia DPH practice),
 * not per line. In non_vat mode no recap is produced; in reverse_charge
 * the bases are listed but VAT stays zero.
 */
export function calcTotals(items: LineItem[], vatMode: VatMode): InvoiceTotals {
	const baseByRate = new Map<number, number>();
	let subtotalCents = 0;

	for (const item of items) {
		const net = calcLineNetCents(item);
		subtotalCents += net;
		const rate = vatMode === 'non_vat' ? 0 : item.vatRate;
		baseByRate.set(rate, (baseByRate.get(rate) ?? 0) + net);
	}

	const recap: VatRecapRow[] =
		vatMode === 'non_vat'
			? []
			: [...baseByRate.entries()]
					.sort(([a], [b]) => a - b)
					.map(([rate, baseCents]) => {
						const vatCents = vatMode === 'vat' ? roundHalfUp((baseCents * rate) / 100) : 0;
						return { rate, baseCents, vatCents, totalCents: baseCents + vatCents };
					});

	const vatCents = recap.reduce((sum, row) => sum + row.vatCents, 0);
	return { subtotalCents, vatCents, totalCents: subtotalCents + vatCents, recap };
}

/** Totals frozen in a stored document; recalculated when the record has none. */
export function storedTotals(json: string, items: LineItem[], vatMode: VatMode): InvoiceTotals {
	const stored = JSON.parse(json || '{}') as Partial<InvoiceTotals>;
	return Number.isFinite(stored.totalCents) && stored.recap ? (stored as InvoiceTotals) : calcTotals(items, vatMode);
}
