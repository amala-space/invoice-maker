import { fail, redirect } from '@sveltejs/kit';
import { checkbox, documentProblem, parseCustomerSelection, parseItems, text, vatMode } from '$lib/server/forms';
import {
	createInvoice,
	invoiceNumberExists,
	issueInvoice,
	previewInvoiceNumber
} from '$lib/server/repos/invoices';
import { getCompany, getInvoiceDefaults, supplierProblem } from '$lib/server/repos/settings';
import { todayISO } from '$lib/server/db';
import type { Actions, PageServerLoad } from './$types';

function addDays(date: string, days: number): string {
	const value = new Date(`${date}T12:00:00Z`);
	value.setUTCDate(value.getUTCDate() + days);
	return value.toISOString().slice(0, 10);
}

export const load: PageServerLoad = () => {
	const defaults = getInvoiceDefaults();
	const today = todayISO();
	return {
		vatMode: getCompany().vatMode,
		defaults,
		today,
		dueDate: addDays(today, defaults.dueDays),
		nextNumber: previewInvoiceNumber(Number(today.slice(0, 4)))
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
		const problem = documentProblem(data, { issueDate: 'Dátum vystavenia', dueDate: 'Splatnosť', deliveryDate: 'Dátum dodania' });
		if (problem) return fail(400, { message: problem });
		const mode = vatMode(data);
		if (text(data, 'intent') === 'issue') {
			const missing = supplierProblem(mode);
			if (missing) return fail(400, { message: missing });
		}
		// Checked before the draft exists so a clash cannot leave a half-created invoice behind.
		const number = text(data, 'number');
		if (number && invoiceNumberExists(number)) {
			return fail(400, { message: `Faktúra s číslom ${number} už existuje.` });
		}
		const invoice = createInvoice({
			...customer,
			currency: text(data, 'currency') || 'EUR', issueDate: text(data, 'issueDate'),
			dueDate: text(data, 'dueDate'), deliveryDate: text(data, 'deliveryDate'),
			vatMode: mode, items, note: text(data, 'note'),
			bilingual: checkbox(data, 'bilingual'), showPaymentQr: checkbox(data, 'showPaymentQr'),
			showRegister: checkbox(data, 'showRegister')
		});
		const intent = text(data, 'intent');
		if (intent === 'issue') issueInvoice(invoice.id, number);
		// Preview keeps the invoice a draft; the typed number rides along so the sheet shows it.
		if (intent === 'preview') {
			const query = number ? `?number=${encodeURIComponent(number)}` : '';
			redirect(303, `/invoices/${invoice.id}/print${query}`);
		}
		redirect(303, `/invoices/${invoice.id}`);
	}
};
