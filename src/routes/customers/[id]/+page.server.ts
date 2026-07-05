import { error, fail, redirect } from '@sveltejs/kit';
import { getCustomer, updateCustomer } from '$lib/server/repos/customers';
import { text } from '$lib/server/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const customer = getCustomer(params.id);
	if (!customer) error(404, 'Zákazník neexistuje');
	return { customer };
};

export const actions: Actions = {
	default: async ({ params, request }) => {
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
