import { fail, redirect } from '@sveltejs/kit';
import { parseCustomerSelection, parseItems, text, vatMode } from '$lib/server/forms';
import { listCustomers } from '$lib/server/repos/customers';
import { createQuote, issueQuote } from '$lib/server/repos/quotes';
import { getInvoiceDefaults, getQuoteDefaults } from '$lib/server/repos/settings';
import { todayISO } from '$lib/server/db';
import type { Actions, PageServerLoad } from './$types';

function addDays(date: string, days: number): string {
	const value = new Date(`${date}T12:00:00Z`);
	value.setUTCDate(value.getUTCDate() + days);
	return value.toISOString().slice(0, 10);
}

export const load: PageServerLoad = () => {
	const today = todayISO();
	return {
		customers: listCustomers(),
		invoiceDefaults: getInvoiceDefaults(),
		quoteDefaults: getQuoteDefaults(),
		today,
		validUntil: addDays(today, getQuoteDefaults().validityDays)
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const items = parseItems(data);
		let customer: ReturnType<typeof parseCustomerSelection>;
		try {
			customer = parseCustomerSelection(data);
		} catch {
			return fail(400, { message: 'Vyberte uloženého zákazníka alebo firmu z registra.' });
		}
		if (!items.length) return fail(400, { message: 'Pridajte aspoň jednu položku.' });
		const quote = createQuote({
			...customer,
			currency: text(data, 'currency') || 'EUR',
			issueDate: text(data, 'issueDate'),
			validUntil: text(data, 'validUntil'),
			vatMode: vatMode(data),
			items,
			note: text(data, 'note')
		});
		if (text(data, 'intent') === 'issue') issueQuote(quote.id);
		redirect(303, `/quotes/${quote.id}`);
	}
};
