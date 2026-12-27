import { fail, redirect } from '@sveltejs/kit';
import { documentProblem, parseCustomerSelection, parseItems, text, vatMode } from '$lib/server/forms';
import { createQuote, issueQuote } from '$lib/server/repos/quotes';
import { getCompany, getInvoiceDefaults, getQuoteDefaults, supplierProblem } from '$lib/server/repos/settings';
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
		vatMode: getCompany().vatMode,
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
		const problem = documentProblem(data, { issueDate: 'Dátum vystavenia', validUntil: 'Platná do' });
		if (problem) return fail(400, { message: problem });
		const mode = vatMode(data);
		if (text(data, 'intent') === 'issue') {
			const missing = supplierProblem(mode);
			if (missing) return fail(400, { message: missing });
		}
		const quote = createQuote({
			...customer,
			currency: text(data, 'currency') || 'EUR',
			issueDate: text(data, 'issueDate'),
			validUntil: text(data, 'validUntil'),
			vatMode: mode,
			items,
			note: text(data, 'note')
		});
		if (text(data, 'intent') === 'issue') issueQuote(quote.id);
		redirect(303, `/quotes/${quote.id}`);
	}
};
