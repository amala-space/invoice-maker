import { error, fail, redirect } from '@sveltejs/kit';
import { checkbox, documentProblem, parseCustomerSelection, parseItems, text, vatMode } from '$lib/server/forms';
import { getCustomer } from '$lib/server/repos/customers';
import { getInvoice, updateInvoice } from '$lib/server/repos/invoices';
import { getInvoiceDefaults } from '$lib/server/repos/settings';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const invoice = getInvoice(params.id);
	if (!invoice) error(404, 'Faktúra neexistuje');
	if (invoice.status !== 'draft') error(400, 'Upravovať možno iba koncept');
	return { invoice, defaults: getInvoiceDefaults(), customer: invoice.customerId ? getCustomer(invoice.customerId) : invoice.customerSnapshot };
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
		const problem = documentProblem(data, { issueDate: 'Dátum vystavenia', dueDate: 'Splatnosť', deliveryDate: 'Dátum dodania' });
		if (problem) return fail(400, { message: problem });
		updateInvoice(params.id, {
			...customer, currency: text(data, 'currency') || 'EUR',
			issueDate: text(data, 'issueDate'), dueDate: text(data, 'dueDate'), deliveryDate: text(data, 'deliveryDate'),
			vatMode: vatMode(data), items, note: text(data, 'note'),
			bilingual: checkbox(data, 'bilingual'), showPaymentQr: checkbox(data, 'showPaymentQr'),
			showRegister: checkbox(data, 'showRegister')
		});
		redirect(303, `/invoices/${params.id}`);
	}
};
