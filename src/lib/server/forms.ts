import type { CustomerDetails, LineItem, VatMode } from '$lib/domain/types';

export function text(data: FormData, key: string): string {
	return String(data.get(key) ?? '').trim();
}

export function numberValue(data: FormData, key: string, fallback = 0): number {
	const value = Number(data.get(key));
	return Number.isFinite(value) ? value : fallback;
}

/** Unchecked checkboxes are absent from FormData, so missing means false. */
export function checkbox(data: FormData, key: string): boolean {
	const value = data.get(key);
	return value !== null && value !== 'false' && value !== '0';
}

export function parseItems(data: FormData): LineItem[] {
	const descriptions = data.getAll('itemDescription').map(String);
	const quantities = data.getAll('itemQuantity').map(Number);
	const units = data.getAll('itemUnit').map(String);
	const prices = data.getAll('itemPrice').map(Number);
	const rates = data.getAll('itemVatRate').map(Number);
	const discounts = data.getAll('itemDiscount').map(Number);
	return descriptions
		.map((description, index) => ({
			description: description.trim(),
			quantity: quantities[index] || 0,
			unit: units[index] || 'ks',
			unitPriceCents: Math.round((prices[index] || 0) * 100),
			vatRate: rates[index] || 0,
			discountPct: discounts[index] || 0
		}))
		.filter((item) => item.description);
}

function isCalendarDate(value: string): boolean {
	if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T12:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * First problem with the submitted rows or dates, or null. `parseItems` drops rows without a
 * description and coerces bad numbers to zero, so without this an amount could vanish unnoticed.
 */
export function documentProblem(data: FormData, dates: Record<string, string>): string | null {
	for (const [key, label] of Object.entries(dates)) {
		if (!isCalendarDate(text(data, key))) return `${label}: zadajte platný dátum.`;
	}
	const column = (key: string) => data.getAll(key).map((value) => String(value).trim());
	const prices = column('itemPrice');
	const quantities = column('itemQuantity');
	const discounts = column('itemDiscount');
	const rates = column('itemVatRate');
	let filled = 0;
	for (const [index, description] of column('itemDescription').entries()) {
		const row = `Položka ${index + 1}`;
		if (!description) {
			if (Number(prices[index] || 0) !== 0) return `${row}: chýba popis.`;
			continue;
		}
		filled++;
		const quantity = Number(quantities[index] || NaN);
		if (!Number.isFinite(quantity) || quantity <= 0) return `${row}: množstvo musí byť väčšie ako 0.`;
		if (!Number.isFinite(Number(prices[index] || NaN))) return `${row}: zadajte cenu.`;
		const discount = Number(discounts[index] || 0);
		if (!(discount >= 0 && discount <= 100)) return `${row}: zľava musí byť od 0 do 100 %.`;
		const rate = Number(rates[index] || 0);
		if (!(rate >= 0 && rate <= 100)) return `${row}: DPH musí byť od 0 do 100 %.`;
	}
	return filled ? null : 'Pridajte aspoň jednu položku.';
}

export function vatMode(data: FormData, key = 'vatMode'): VatMode {
	const value = text(data, key);
	return value === 'vat' || value === 'reverse_charge' ? value : 'non_vat';
}

export function parseCustomerSelection(data: FormData): {
	customerId: string | null;
	customerSnapshot: CustomerDetails | null;
} {
	const customerId = text(data, 'customerId');
	if (customerId) return { customerId, customerSnapshot: null };
	try {
		const value = JSON.parse(text(data, 'customerSnapshot')) as Partial<CustomerDetails>;
		const ico = value.ico ?? '';
		if (!value.name?.trim() || !/^\d{8}$/.test(ico)) throw new Error('invalid');
		return {
			customerId: null,
			customerSnapshot: {
				name: value.name.trim(),
				ico,
				dic: value.dic ?? '',
				icDph: value.icDph ?? '',
				street: value.street ?? '',
				city: value.city ?? '',
				zip: value.zip ?? '',
				country: value.country || 'SK',
				email: value.email ?? '',
				phone: value.phone ?? '',
				tags: []
			}
		};
	} catch {
		throw new Error('A saved or valid registry customer is required');
	}
}
