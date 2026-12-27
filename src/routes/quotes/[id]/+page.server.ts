import { error, fail, redirect } from '@sveltejs/kit';
import { todayISO } from '$lib/server/db';
import {
	convertQuoteToInvoice,
	deleteQuote,
	getQuote,
	issueQuote,
	setQuoteStatus
} from '$lib/server/repos/quotes';
import { supplierProblem } from '$lib/server/repos/settings';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const quote = getQuote(params.id);
	if (!quote) error(404, 'Cenová ponuka neexistuje');
	return { quote, today: todayISO() };
};

export const actions: Actions = {
	issue: ({ params }) => {
		const quote = getQuote(params.id);
		if (!quote) error(404, 'Cenová ponuka neexistuje');
		const missing = supplierProblem(quote.vatMode);
		if (missing) return fail(400, { message: missing });
		issueQuote(params.id);
		return { success: true };
	},
	accept: ({ params }) => {
		setQuoteStatus(params.id, 'accepted');
		return { success: true };
	},
	reject: ({ params }) => {
		setQuoteStatus(params.id, 'rejected');
		return { success: true };
	},
	expire: ({ params }) => {
		setQuoteStatus(params.id, 'expired');
		return { success: true };
	},
	convert: ({ params }) => {
		let invoice;
		try {
			invoice = convertQuoteToInvoice(params.id);
		} catch (cause) {
			const message = cause instanceof Error && cause.message === 'Quote already converted'
				? 'Cenová ponuka už bola premenená na faktúru.'
				: 'Cenovú ponuku možno premeniť iba raz po vystavení.';
			return fail(400, { message });
		}
		redirect(303, `/invoices/${invoice.id}`);
	},
	delete: ({ params }) => {
		deleteQuote(params.id);
		redirect(303, '/quotes');
	}
};
