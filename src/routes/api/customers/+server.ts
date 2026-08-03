import { lookupIco } from '$lib/server/ico-lookup';
import { createCustomer, listCustomers, updateCustomer } from '$lib/server/repos/customers';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = (await request.json()) as { ico?: unknown };
	const ico = typeof body.ico === 'string' ? body.ico.replace(/\s/g, '') : '';
	if (!/^\d{8}$/.test(ico)) return json({ message: 'IČO musí mať 8 číslic.' }, { status: 400 });
	const existing = listCustomers({ includeArchived: true }).find((customer) => customer.ico === ico);
	if (existing) {
		// Rows saved while the registry parser was broken have no address; refill it once.
		if (existing.street || existing.city || existing.zip) return json({ customer: existing });
		try {
			const company = await lookupIco(ico, fetch);
			const refreshed = updateCustomer(existing.id, {
				...existing,
				street: company.street,
				city: company.city,
				zip: company.zip,
				dic: existing.dic || company.dic,
				icDph: existing.icDph || company.icDph,
				country: existing.country || company.country || 'SK'
			});
			return json({ customer: refreshed ?? existing });
		} catch {
			return json({ customer: existing });
		}
	}
	try {
		const company = await lookupIco(ico, fetch);
		const customer = createCustomer({
			name: company.name,
			ico: company.ico,
			dic: company.dic,
			icDph: company.icDph,
			street: company.street,
			city: company.city,
			zip: company.zip,
			country: company.country || 'SK',
			email: '',
			phone: '',
			tags: []
		});
		return json({ customer }, { status: 201 });
	} catch (error) {
		return json(
			{ message: error instanceof Error ? error.message : 'Firmu sa nepodarilo uložiť.' },
			{ status: 503 }
		);
	}
};
