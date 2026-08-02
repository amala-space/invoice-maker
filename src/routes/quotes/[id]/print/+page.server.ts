import { error } from '@sveltejs/kit';
import { getQuote } from '$lib/server/repos/quotes';
import { getInvoiceDefaults } from '$lib/server/repos/settings';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const quote = getQuote(params.id);
	if (!quote) error(404, 'Cenová ponuka neexistuje');
	if (quote.status === 'draft' || !quote.number || !quote.customerSnapshot || !quote.supplierSnapshot) {
		error(400, 'Pred tlačou treba cenovú ponuku vystaviť');
	}
	return { quote, showBranding: getInvoiceDefaults().showBranding };
};
