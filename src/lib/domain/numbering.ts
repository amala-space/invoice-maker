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

/** Regex matching numbers produced by `scheme` for any year — used to spot a full number. */
function anyYearMatcher(scheme: string): RegExp {
	const pattern = scheme
		.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		.replace('YYYY', '\\d{4}')
		.replace('YY', '\\d{2}')
		.replace(/#+/, '\\d+');
	return new RegExp(`^${pattern}$`);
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

/**
 * Sequence a user-supplied starting point means for `year`, or null when it does not apply.
 * Accepts a full number in the scheme ("2026006", "FA-2026/006") or a bare sequence ("6").
 * A full number for another year is ignored — sequences are per year.
 */
export function parseSequenceStart(scheme: string, year: number, start: string): number | null {
	const value = start.trim();
	if (!value) return null;
	const match = schemeMatcher(scheme, year).exec(value);
	if (match) return parseInt(match[1], 10) || null;
	if (anyYearMatcher(scheme).test(value)) return null;
	return /^\d+$/.test(value) ? parseInt(value, 10) || null : null;
}

/**
 * Next number in the scheme given all existing invoice numbers. Sequence resets per year.
 * `startSeq` lifts the floor (e.g. continuing numbering from another system); existing
 * numbers always win when they are already higher, so numbers stay unique and ascending.
 */
export function nextInvoiceNumber(
	scheme: string,
	year: number,
	existing: string[],
	startSeq = 1
): string {
	const matcher = schemeMatcher(scheme, year);
	let maxSeq = 0;
	for (const number of existing) {
		const match = matcher.exec(number);
		if (match) maxSeq = Math.max(maxSeq, parseInt(match[1], 10));
	}
	return formatInvoiceNumber(scheme, year, Math.max(maxSeq + 1, startSeq));
}

/** Variable symbol: digits of the invoice number, max 10 (Slovak banking rule). */
export function variableSymbolFrom(invoiceNumber: string): string {
	return invoiceNumber.replace(/\D/g, '').slice(0, 10);
}
