import { error, fail, redirect } from '@sveltejs/kit';
import { getCustomer, updateCustomer } from '$lib/server/repos/customers';
import { lookupIco } from '$lib/server/ico-lookup';
import { text } from '$lib/server/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const customer = getCustomer(params.id);
	if (!customer) error(404, 'Zákazník neexistuje');
	return { customer };
};

export const actions: Actions = {
	/** Pull name and address from the registry again, for records saved with gaps. */
	refresh: async ({ params, fetch }) => {
		const customer = getCustomer(params.id);
		if (!customer) error(404, 'Zákazník neexistuje');
		if (!/^\d{8}$/.test(customer.ico)) return fail(400, { message: 'Zákazník nemá platné IČO.' });
		try {
			const company = await lookupIco(customer.ico, fetch);
			updateCustomer(params.id, {
				...customer,
				name: company.name || customer.name,
				street: company.street || customer.street,
				city: company.city || customer.city,
				zip: company.zip || customer.zip,
				dic: company.dic || customer.dic,
				icDph: company.icDph || customer.icDph,
				country: company.country || customer.country || 'SK'
			});
		} catch {
			return fail(503, { message: 'Register je dočasne nedostupný.' });
		}
		return { success: true };
	},
	save: async ({ params, request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { message: 'Názov zákazníka je povinný.' });
		updateCustomer(params.id, {
			name, ico: text(data, 'ico'), dic: text(data, 'dic'), icDph: text(data, 'icDph'),
			street: text(data, 'street'), city: text(data, 'city'), zip: text(data, 'zip'),
			country: text(data, 'country') || 'SK', email: text(data, 'email'), phone: text(data, 'phone'),
			tags: text(data, 'tags').split(',').map((tag) => tag.trim()).filter(Boolean)
		});
		redirect(303, '/customers');
	}
};
