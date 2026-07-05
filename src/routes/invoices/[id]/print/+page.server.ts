import { error } from '@sveltejs/kit';
import { createPayBySquare } from '$lib/server/paybysquare';
import { getInvoice } from '$lib/server/repos/invoices';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const invoice = getInvoice(params.id);
	if (!invoice) error(404, 'Faktúra neexistuje');
	if (invoice.status === 'draft' || !invoice.customerSnapshot || !invoice.supplierSnapshot) {
		error(400, 'Pred tlačou treba faktúru vystaviť');
	}
	const remainingCents = Math.max(0, invoice.totals.totalCents - invoice.paidCents);
	let paymentQr: string | null = null;
	if (remainingCents > 0 && invoice.supplierSnapshot.iban) {
		try {
			paymentQr = (
				await createPayBySquare({
					iban: invoice.supplierSnapshot.iban,
					amountCents: remainingCents,
					currency: invoice.currency,
					variableSymbol: invoice.variableSymbol,
					note: `Faktúra ${invoice.number}`,
					beneficiaryName: invoice.supplierSnapshot.name,
					dueDate: invoice.dueDate
				})
			).qrDataUri;
		} catch {
			paymentQr = null;
		}
	}
	return { invoice, paymentQr, remainingCents };
};
