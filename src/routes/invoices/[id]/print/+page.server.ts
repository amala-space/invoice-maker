import { error } from '@sveltejs/kit';
import { calcTotals } from '$lib/domain/invoice-calc';
import { variableSymbolFrom } from '$lib/domain/numbering';
import { createPayBySquare } from '$lib/server/paybysquare';
import { getCustomer } from '$lib/server/repos/customers';
import { getInvoice, previewInvoiceNumber } from '$lib/server/repos/invoices';
import { getCompany, getInvoiceDefaults } from '$lib/server/repos/settings';
import { todayISO } from '$lib/server/db';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const stored = getInvoice(params.id);
	if (!stored) error(404, 'Faktúra neexistuje');
	// A draft has no snapshots or number yet, so preview fills them from current settings.
	const isDraft = stored.status === 'draft';
	const number =
		stored.number ??
		url.searchParams.get('number')?.trim() ??
		previewInvoiceNumber(Number((stored.issueDate || todayISO()).slice(0, 4)));
	const invoice = isDraft
		? {
				...stored,
				number,
				variableSymbol: variableSymbolFrom(number),
				customerSnapshot:
					stored.customerSnapshot ?? (stored.customerId ? getCustomer(stored.customerId) : null),
				supplierSnapshot: getCompany(),
				totals: calcTotals(stored.items, stored.vatMode)
			}
		: stored;
	if (!invoice.customerSnapshot || !invoice.supplierSnapshot) {
		error(400, 'Faktúre chýbajú údaje dodávateľa alebo odberateľa');
	}
	const defaults = getInvoiceDefaults();
	const remainingCents = Math.max(0, invoice.totals.totalCents - invoice.paidCents);
	let paymentQr: string | null = null;
	if (invoice.showPaymentQr && remainingCents > 0 && invoice.supplierSnapshot.iban) {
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
	const corrected = invoice.correctsInvoiceId ? getInvoice(invoice.correctsInvoiceId) : null;
	return {
		invoice,
		paymentQr,
		remainingCents,
		showBranding: defaults.showBranding,
		isDraft,
		corrected: corrected && { number: corrected.number, issueDate: corrected.issueDate }
	};
};
