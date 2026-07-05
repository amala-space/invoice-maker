import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { closeDb } from '$lib/server/db';
import { createCustomer, listCustomers } from '$lib/server/repos/customers';
import { GET } from './search/+server';
import { POST } from './+server';

let dir: string;
const saved = {
	name: 'Acme Local', ico: '11111111', dic: '', icDph: '', street: '', city: 'Žilina', zip: '',
	country: 'SK', email: '', phone: '', tags: []
};

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-api-'));
	process.env.DATA_DIR = dir;
});

afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

describe('customer API', () => {
	test('combines saved customers and ORSF registry matches', async () => {
		createCustomer(saved);
		const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({
			hits: [{ ico: '22222222', name: 'Acme Registry', city: 'Bratislava', status: 'aktívna' }]
		})));
		const response = await GET({
			url: new URL('http://localhost/api/customers/search?q=Acme'), fetch: fetcher
		} as never);
		await expect(response.json()).resolves.toMatchObject({
			local: [{ source: 'local', name: 'Acme Local' }],
			registry: [{ source: 'registry', name: 'Acme Registry', ico: '22222222' }],
			registryError: ''
		});
	});

	test('saves a full company lookup once and reuses its IČO', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
			ico: '31322832', name: 'SLOVNAFT, a.s.', dic: '2020372640', icDph: '',
			address: { street: 'Vlčie hrdlo 1', postalCode: '82107', city: 'Bratislava', country: 'SK' }
		})));
		const makeEvent = () => ({
			request: new Request('http://localhost/api/customers', {
				method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ico: '31322832' })
			}),
			fetch: fetcher
		} as never);
		const first = await POST(makeEvent());
		const second = await POST(makeEvent());
		const firstBody = await first.json();
		const secondBody = await second.json();
		expect(firstBody.customer.id).toBe(secondBody.customer.id);
		expect(listCustomers({ includeArchived: true })).toHaveLength(1);
	});
});
