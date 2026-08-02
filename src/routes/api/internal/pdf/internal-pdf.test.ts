import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { closeDb } from '$lib/server/db';
import { createQuote, issueQuote } from '$lib/server/repos/quotes';
import { GET, POST } from './+server';

let dir: string;

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-internal-pdf-'));
	process.env.DATA_DIR = dir;
	process.env.INVOICEOS_PDF_TOKEN = 'private-token';
});

afterEach(() => {
	closeDb();
	delete process.env.DATA_DIR;
	delete process.env.INVOICEOS_PDF_TOKEN;
	fs.rmSync(dir, { recursive: true, force: true });
});

function event(request: Request, address = '127.0.0.1') {
	return { request, getClientAddress: () => address } as never;
}

describe('internal desktop PDF validation endpoint', () => {
	test('refuses unauthenticated and non-loopback requests without revealing the token', async () => {
		const request = new Request('http://127.0.0.1/api/internal/pdf', {
			method: 'POST', body: JSON.stringify({ quoteId: 'quote-123' })
		});
		const unauthorized = await POST(event(request));
		const remote = await POST(event(new Request('http://127.0.0.1/api/internal/pdf', {
			method: 'POST', headers: { authorization: 'Bearer private-token' }, body: JSON.stringify({ quoteId: 'quote-123' })
		}), '10.0.0.2'));

		expect(unauthorized.status).toBe(403);
		expect(remote.status).toBe(403);
		expect(await unauthorized.text()).not.toContain('private-token');
	});

	test('safely rejects a non-ASCII bearer value with the same JavaScript length as the token', async () => {
		const response = await POST(event(new Request('http://127.0.0.1/api/internal/pdf', {
			method: 'POST',
			headers: { authorization: `Bearer é${'a'.repeat(12)}` },
			body: JSON.stringify({ quoteId: 'quote-123' })
		})));

		expect(response.status).toBe(403);
	});

	test('returns only the canonical print path for an issued quote', async () => {
		const quote = issueQuote(createQuote({
			customerId: null,
			customerSnapshot: {
				name: 'Acme', ico: '', dic: '', icDph: '', street: '', city: '', zip: '', country: 'SK', email: '', phone: '', tags: []
			},
			currency: 'EUR', issueDate: '2026-08-02', validUntil: '2026-08-16', vatMode: 'non_vat', items: [], note: ''
		}).id)!;

		const response = await POST(event(new Request('http://127.0.0.1/api/internal/pdf', {
			method: 'POST',
			headers: { authorization: 'Bearer private-token', 'content-type': 'application/json' },
			body: JSON.stringify({ quoteId: quote.id })
		})));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ printPath: `/quotes/${quote.id}/print` });
	});

	test('does not expose an internal GET route', async () => {
		expect((await GET(event(new Request('http://127.0.0.1/api/internal/pdf')))).status).toBe(405);
	});
});
