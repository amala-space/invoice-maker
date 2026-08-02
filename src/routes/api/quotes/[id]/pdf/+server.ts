import { generateQuotePdf } from '$lib/server/pdf';
import { getQuote } from '$lib/server/repos/quotes';
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url }) => {
	const quote = getQuote(params.id);
	if (!quote) error(404, 'Cenová ponuka neexistuje');
	if (quote.status === 'draft' || !quote.number) error(400, 'Pred exportom treba cenovú ponuku vystaviť');
	try {
		const pdf = await generateQuotePdf({ id: quote.id, number: quote.number, origin: url.origin });
		const body = new Uint8Array(pdf);
		const filename = quote.number.replace(/[^a-zA-Z0-9._-]+/g, '-');
		return new Response(body.buffer, {
			headers: {
				'content-type': 'application/pdf',
				'content-disposition': `attachment; filename="${filename}.pdf"`,
				'cache-control': 'no-store'
			}
		});
	} catch {
		redirect(303, `/quotes/${quote.id}/print`);
	}
};
