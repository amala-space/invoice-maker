import { error, fail, redirect } from '@sveltejs/kit';
import { text, numberValue } from '$lib/server/forms';
import {
	addPayment,
	cancelInvoice,
	createCorrectiveInvoice,
	deleteInvoice,
	getInvoice,
	invoiceNumberExists,
	issueInvoice,
	listCorrections,
	previewInvoiceNumber
} from '$lib/server/repos/invoices';
import { todayISO } from '$lib/server/db';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const invoice = getInvoice(params.id);
	if (!invoice) error(404, 'Faktúra neexistuje');
	const corrected = invoice.correctsInvoiceId ? getInvoice(invoice.correctsInvoiceId) : null;
	return {
		invoice,
		today: todayISO(),
		nextNumber: previewInvoiceNumber(Number((invoice.issueDate || todayISO()).slice(0, 4))),
		corrections: listCorrections(invoice.id),
		corrected: corrected && { id: corrected.id, number: corrected.number, issueDate: corrected.issueDate }
	};
};

export const actions: Actions = {
	issue: async ({ params, request }) => {
		const number = text(await request.formData(), 'number');
		if (number && invoiceNumberExists(number)) {
			return fail(400, { message: `Faktúra s číslom ${number} už existuje.` });
		}
		issueInvoice(params.id, number);
		return { success: true };
	},
	pay: async ({ params, request }) => {
		const data = await request.formData();
		const amountCents = Math.round(numberValue(data, 'amount') * 100);
		if (amountCents <= 0) return fail(400, { message: 'Suma musí byť kladná.' });
		addPayment(params.id, { amountCents, date: text(data, 'date'), note: text(data, 'note') });
		return { success: true };
	},
	cancel: async ({ params, request }) => {
		const reason = text(await request.formData(), 'reason');
		if (!reason) return fail(400, { message: 'Uveďte dôvod storna.' });
		try {
			cancelInvoice(params.id, reason);
		} catch (cause) {
			return fail(400, { message: (cause as Error).message });
		}
		return { success: true };
	},
	correct: ({ params }) => {
		let corrective;
		try {
			corrective = createCorrectiveInvoice(params.id, todayISO());
		} catch (cause) {
			return fail(400, { message: (cause as Error).message });
		}
		redirect(303, `/invoices/${corrective.id}/edit`);
	},
	delete: ({ params }) => {
		try {
			// The UI only offers this behind an explicit confirmation, drafts included.
			deleteInvoice(params.id, { allowIssued: true });
		} catch (cause) {
			const reason = (cause as Error).message;
			if (reason.includes('corrective')) {
				return fail(400, {
					message: 'Faktúru s opravnou faktúrou nie je možné zmazať. Najprv zmažte opravnú faktúru.'
				});
			}
			if (reason.startsWith('Invoice was created from quote')) {
				return fail(400, {
					message: `Faktúra vznikla z cenovej ponuky ${reason.replace('Invoice was created from quote', '').trim()}. Zmazať ju možno až po zmazaní ponuky.`
				});
			}
			return fail(400, { message: 'Faktúru sa nepodarilo zmazať.' });
		}
		redirect(303, '/invoices');
	}
};
