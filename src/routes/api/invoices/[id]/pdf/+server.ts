import { generateInvoicePdf } from '$lib/server/pdf';
import { getInvoice } from '$lib/server/repos/invoices';
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url }) => {
	const invoice = getInvoice(params.id);
	if (!invoice) error(404, 'Faktúra neexistuje');
	if (invoice.status === 'draft' || !invoice.number) error(400, 'Pred exportom treba faktúru vystaviť');
	try {
		const pdf = await generateInvoicePdf({ id: invoice.id, number: invoice.number, origin: url.origin });
		const body = new Uint8Array(pdf);
		const filename = invoice.number.replace(/[^a-zA-Z0-9._-]+/g, '-');
		return new Response(body.buffer, {
			headers: {
				'content-type': 'application/pdf',
				'content-disposition': `attachment; filename="${filename}.pdf"`,
				'cache-control': 'no-store'
			}
		});
	} catch (cause) {
		console.error('PDF generation failed', cause);
		redirect(303, `/invoices/${invoice.id}/print`);
	}
};
