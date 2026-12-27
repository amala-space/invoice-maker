import { error, fail, redirect } from '@sveltejs/kit';
import { parseCustomerSelection, parseItems, text, vatMode } from '$lib/server/forms';
import { getCustomer } from '$lib/server/repos/customers';
import { getQuote, updateQuote } from '$lib/server/repos/quotes';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const quote = getQuote(params.id);
	if (!quote) error(404, 'Cenová ponuka neexistuje');
	if (quote.status !== 'draft') error(400, 'Upravovať možno iba koncept');
	return { quote, customer: quote.customerId ? getCustomer(quote.customerId) : quote.customerSnapshot };
};

export const actions: Actions = {
	default: async ({ params, request }) => {
		const data = await request.formData();
		const items = parseItems(data);
		let customer: ReturnType<typeof parseCustomerSelection>;
		try {
			customer = parseCustomerSelection(data);
		} catch {
			return fail(400, { message: 'Vyberte uloženého zákazníka alebo firmu z registra.' });
		}
		if (!items.length) return fail(400, { message: 'Pridajte aspoň jednu položku.' });
		updateQuote(params.id, {
			...customer,
			currency: text(data, 'currency') || 'EUR',
			issueDate: text(data, 'issueDate'),
			validUntil: text(data, 'validUntil'),
			vatMode: vatMode(data),
			items,
			note: text(data, 'note')
		});
		redirect(303, `/quotes/${params.id}`);
	}
};
