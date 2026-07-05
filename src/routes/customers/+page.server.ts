import { fail } from '@sveltejs/kit';
import { createCustomer, listCustomers, setCustomerArchived } from '$lib/server/repos/customers';
import { text } from '$lib/server/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({
	customers: listCustomers({ includeArchived: url.searchParams.has('archived'), search: url.searchParams.get('q') || undefined }),
	query: url.searchParams.get('q') ?? '',
	showArchived: url.searchParams.has('archived')
});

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
	}
};
