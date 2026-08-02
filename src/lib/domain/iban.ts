/** IBAN lengths for countries a Slovak business realistically bills from/to. */
const IBAN_LENGTHS: Record<string, number> = {
	AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24,
	FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IT: 27, LT: 20, LU: 20,
	LV: 21, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24
};

/** Strip spaces and upper-case; storage/display format is the compact one. */
export function normalizeIban(value: string): string {
	return value.replace(/\s+/g, '').toUpperCase();
}

/** ISO 7064 mod-97-10: rearrange, map letters to digits, remainder must be 1. */
function mod97(iban: string): number {
	const rearranged = iban.slice(4) + iban.slice(0, 4);
	let remainder = 0;
	for (const char of rearranged) {
		const digits = char >= 'A' && char <= 'Z' ? String(char.charCodeAt(0) - 55) : char;
		for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
	}
	return remainder;
}

/** True for a structurally valid IBAN with a correct checksum (empty is not valid). */
export function isValidIban(value: string): boolean {
	const iban = normalizeIban(value);
	if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
	const expectedLength = IBAN_LENGTHS[iban.slice(0, 2)];
	if (expectedLength && iban.length !== expectedLength) return false;
	return mod97(iban) === 1;
}
