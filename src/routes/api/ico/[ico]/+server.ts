import { lookupIco } from '$lib/server/ico-lookup';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, fetch }) => {
	try {
		return json(await lookupIco(params.ico, fetch));
	} catch (error) {
		const message = error instanceof Error ? error.message : 'IČO lookup failed';
		const status = message === 'Company not found' ? 404 : message.includes('8 digits') ? 400 : 503;
		return json({ message }, { status });
	}
};
