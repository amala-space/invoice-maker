import { searchCompanies } from '$lib/server/ico-lookup';
import { listCustomers } from '$lib/server/repos/customers';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
	const query = url.searchParams.get('q')?.trim() ?? '';
	if (query.length < 2) return json({ local: [], registry: [], registryError: '' });
	const local = listCustomers({ search: query }).map((customer) => ({
		source: 'local' as const,
		id: customer.id,
		name: customer.name,
		ico: customer.ico,
		city: customer.city
	}));
	try {
		const registry = (await searchCompanies(query, fetch)).map((company) => ({
			source: 'registry' as const,
			...company
		}));
		return json({ local, registry, registryError: '' });
	} catch {
		return json({ local, registry: [], registryError: 'Firemný register je momentálne nedostupný.' });
	}
};
