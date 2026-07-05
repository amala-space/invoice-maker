import { error, fail, redirect } from '@sveltejs/kit';
import { text, numberValue } from '$lib/server/forms';
import { addPayment, deleteInvoice, getInvoice, issueInvoice } from '$lib/server/repos/invoices';
import { todayISO } from '$lib/server/db';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const invoice = getInvoice(params.id);
	if (!invoice) error(404, 'Faktúra neexistuje');
	return { invoice, today: todayISO() };
};

export const actions: Actions = {
	issue: ({ params }) => {
		issueInvoice(params.id);
		return { success: true };
	},
	pay: async ({ params, request }) => {
		const data = await request.formData();
		const amountCents = Math.round(numberValue(data, 'amount') * 100);
		if (amountCents <= 0) return fail(400, { message: 'Suma musí byť kladná.' });
		addPayment(params.id, { amountCents, date: text(data, 'date'), note: text(data, 'note') });
		return { success: true };
	},
	delete: ({ params }) => {
		deleteInvoice(params.id);
		redirect(303, '/invoices');
	}
};
