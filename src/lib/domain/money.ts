/** Commercial rounding: half away from zero. Tolerates float artifacts. */
export function roundHalfUp(n: number): number {
	const sign = n < 0 ? -1 : 1;
	// snap tiny float error (e.g. 104.99999999999999) before rounding
	const abs = Math.abs(n) + 1e-9;
	return sign * Math.floor(abs + 0.5);
}

export function formatCents(cents: number, currency: string, locale = 'sk-SK'): string {
	return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}
