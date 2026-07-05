import { fail } from '@sveltejs/kit';
import { createCustomer, listCustomers, setCustomerArchived } from '$lib/server/repos/customers';
import { text } from '$lib/server/forms';
import { lookupIco, searchCompanies } from '$lib/server/ico-lookup';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, fetch }) => {
	const query = url.searchParams.get('q')?.trim() ?? '';
	let registryResults: Awaited<ReturnType<typeof searchCompanies>> = [];
	let registryError = '';
	if (query.length >= 2) {
		try {
			registryResults = await searchCompanies(query, fetch);
		} catch {
			registryError = 'Firemný register je momentálne nedostupný.';
		}
	}
	return {
		customers: listCustomers({ includeArchived: url.searchParams.has('archived'), search: query || undefined }),
		registryResults,
		registryError,
		query,
		showArchived: url.searchParams.has('archived')
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { message: 'Názov zákazníka je povinný.' });
		createCustomer({
			name,
			ico: text(data, 'ico'), dic: text(data, 'dic'), icDph: text(data, 'icDph'),
			street: text(data, 'street'), city: text(data, 'city'), zip: text(data, 'zip'),
			country: text(data, 'country') || 'SK', email: text(data, 'email'), phone: text(data, 'phone'),
			tags: text(data, 'tags').split(',').map((tag) => tag.trim()).filter(Boolean)
		});
		return { success: true };
	},
	archive: async ({ request }) => {
		const data = await request.formData();
		setCustomerArchived(text(data, 'id'), text(data, 'archived') === 'true');
		return { success: true };
	},
	import: async ({ request, fetch }) => {
		const data = await request.formData();
		const ico = text(data, 'ico');
		const existing = listCustomers({ includeArchived: true }).find((customer) => customer.ico === ico);
		if (existing) return { success: true, message: `${existing.name} už je uložený v zákazníkoch.` };
		try {
			const company = await lookupIco(ico, fetch);
			createCustomer({
				name: company.name, ico: company.ico, dic: company.dic, icDph: company.icDph,
				street: company.street, city: company.city, zip: company.zip, country: company.country || 'SK',
				email: '', phone: '', tags: []
			});
			return { success: true, message: `${company.name} bol pridaný medzi zákazníkov.` };
		} catch (error) {
			return fail(503, { message: error instanceof Error ? error.message : 'Firmu sa nepodarilo pridať.' });
		}
	}
};
