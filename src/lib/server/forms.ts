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
