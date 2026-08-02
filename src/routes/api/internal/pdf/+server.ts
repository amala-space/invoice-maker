import { timingSafeEqual } from 'node:crypto';
import { getQuote } from '$lib/server/repos/quotes';
import type { RequestHandler } from './$types';

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const QUOTE_ID = /^[A-Za-z0-9_-]+$/;

function tokenMatches(value: string | null, expected: string | undefined): boolean {
	if (!expected || !value) return false;
	const valueBytes = Buffer.from(value, 'utf8');
	const expectedBytes = Buffer.from(expected, 'utf8');
	if (valueBytes.byteLength !== expectedBytes.byteLength) return false;
	return timingSafeEqual(valueBytes, expectedBytes);
}

function isAuthorized(request: Request, address: string): boolean {
	const header = request.headers.get('authorization');
	const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;
	return LOOPBACK_ADDRESSES.has(address) && tokenMatches(token, process.env.INVOICEOS_PDF_TOKEN);
}

/**
 * Private desktop-only quote validation endpoint. Electron's loopback bridge
 * uses it before navigating its hidden renderer; user supplied URLs are never
 * accepted, only an existing issued quote ID maps to its canonical print path.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (!isAuthorized(request, getClientAddress())) return new Response(null, { status: 403 });
	try {
		const payload = (await request.json()) as { quoteId?: unknown };
		if (typeof payload.quoteId !== 'string' || !QUOTE_ID.test(payload.quoteId)) {
			return new Response(null, { status: 400 });
		}
		const quote = getQuote(payload.quoteId);
		if (!quote || quote.status === 'draft' || !quote.number) return new Response(null, { status: 404 });
		return Response.json({ printPath: `/quotes/${quote.id}/print` }, { headers: { 'cache-control': 'no-store' } });
	} catch {
		return new Response(null, { status: 400 });
	}
};

export const GET: RequestHandler = async () => new Response(null, { status: 405, headers: { allow: 'POST' } });
