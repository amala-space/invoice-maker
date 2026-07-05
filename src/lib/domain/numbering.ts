/**
 * Numbering scheme mini-language:
 *   YYYY → 4-digit year, YY → 2-digit year, runs of # → zero-padded sequence.
 * Example: "FA-YYYY/###" → FA-2026/042
 */
export function formatInvoiceNumber(scheme: string, year: number, seq: number): string {
	return scheme
		.replace('YYYY', String(year))
		.replace('YY', String(year % 100).padStart(2, '0'))
		.replace(/#+/, (pad) => String(seq).padStart(pad.length, '0'));
}

/** Regex matching numbers produced by `scheme` for `year`, capturing the sequence. */
function schemeMatcher(scheme: string, year: number): RegExp {
	const escaped = scheme.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const pattern = escaped
		.replace('YYYY', String(year))
		.replace('YY', String(year % 100).padStart(2, '0'))
		.replace(/#+/, '(\\d+)');
	return new RegExp(`^${pattern}$`);
}

/** Next number in the scheme given all existing invoice numbers. Sequence resets per year. */
export function nextInvoiceNumber(scheme: string, year: number, existing: string[]): string {
	const matcher = schemeMatcher(scheme, year);
	let maxSeq = 0;
	for (const number of existing) {
		const match = matcher.exec(number);
		if (match) maxSeq = Math.max(maxSeq, parseInt(match[1], 10));
	}
	return formatInvoiceNumber(scheme, year, maxSeq + 1);
}

/** Variable symbol: digits of the invoice number, max 10 (Slovak banking rule). */
export function variableSymbolFrom(invoiceNumber: string): string {
	return invoiceNumber.replace(/\D/g, '').slice(0, 10);
}
