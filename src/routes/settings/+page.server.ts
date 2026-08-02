import { fail } from '@sveltejs/kit';
import {
	getCompany,
	getInvoiceDefaults,
	getQuoteDefaults,
	saveCompany,
	saveInvoiceDefaults,
	saveQuoteDefaults
} from '$lib/server/repos/settings';
import { numberValue, text, vatMode } from '$lib/server/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	company: getCompany(),
	defaults: getInvoiceDefaults(),
	quoteDefaults: getQuoteDefaults()
});

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { message: 'Názov firmy je povinný.' });
		saveCompany({
			name,
			ico: text(data, 'ico'),
			dic: text(data, 'dic'),
			icDph: text(data, 'icDph'),
			street: text(data, 'street'),
			city: text(data, 'city'),
			zip: text(data, 'zip'),
			country: text(data, 'country') || 'SK',
			email: text(data, 'email'),
			phone: text(data, 'phone'),
			iban: text(data, 'iban'),
			bic: text(data, 'bic'),
			register: text(data, 'register'),
			vatMode: vatMode(data)
		});
		saveInvoiceDefaults({
			numberingScheme: text(data, 'numberingScheme') || 'YYYY####',
			dueDays: numberValue(data, 'dueDays', 14),
			currency: text(data, 'currency') || 'EUR',
			defaultVatRate: numberValue(data, 'defaultVatRate', 23),
			defaultNote: text(data, 'defaultNote'),
			defaultUnit: text(data, 'defaultUnit') || 'ks'
		});
		saveQuoteDefaults({
			numberingScheme: text(data, 'quoteNumberingScheme') || 'CP-YYYY/###',
			validityDays: numberValue(data, 'quoteValidityDays', 14)
		});
		return { success: true };
	}
};
