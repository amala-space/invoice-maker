import { decode } from 'bysquare/pay';
import { describe, expect, test, vi } from 'vitest';
import { lookupIco, searchCompanies } from './ico-lookup';
import { createPayBySquare } from './paybysquare';

describe('PAY by square', () => {
	test('encodes cents and Slovak payment identifiers and renders a QR data URI', async () => {
		const result = await createPayBySquare({
			iban: 'SK9611000000002918599669',
			amountCents: 12_345,
			currency: 'EUR',
			variableSymbol: '2026001',
			note: 'Faktúra 2026/001',
			beneficiaryName: 'Dodávateľ s. r. o.',
			dueDate: '2026-07-19'
		});

		const payment = decode(result.payload).payments[0];
		expect(payment).toMatchObject({
			amount: 123.45,
			currencyCode: 'EUR',
			variableSymbol: '2026001',
			paymentNote: 'Faktura 2026/001'
		});
		expect(result.qrDataUri).toMatch(/^data:image\/png;base64,/);
	});
});

describe('IČO lookup', () => {
	test('uses the developer-friendly ORSF endpoint and maps invoice fields', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
			new Response(JSON.stringify({
				ico: '31322832', name: 'SLOVNAFT, a.s.', dic: '2020372640', icDph: 'SK2020372640',
				address: { street: 'Vlčie hrdlo 1', postalCode: '82107', city: 'Bratislava', country: 'SK' },
				legalForm: 'akciová spoločnosť'
			}))
		);

		await expect(lookupIco('31322832', fetcher)).resolves.toEqual({
			ico: '31322832',
			name: 'SLOVNAFT, a.s.',
			street: 'Vlčie hrdlo 1',
			zip: '82107',
			city: 'Bratislava',
			country: 'SK',
			legalForm: 'akciová spoločnosť',
			dic: '2020372640',
			icDph: 'SK2020372640'
		});
		expect(fetcher).toHaveBeenCalledOnce();
		expect(fetcher.mock.calls[0][0].toString()).toContain('api.orsf.sk/v1/companies/31322832');
	});

	test('maps the flat ORSF payload that the live API returns today', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
			new Response(JSON.stringify({
				countryCode: 'SK', ico: '31322832', dic: '2020372640', icdph: 'SK7120001713',
				name: 'SLOVNAFT, a.s.', legalForm: 'akciová spoločnosť', status: 'aktívna',
				street: 'Vlčie hrdlo 1', city: 'Bratislava - mestská časť Ružinov', psc: '82107'
			}))
		);

		await expect(lookupIco('31322832', fetcher)).resolves.toEqual({
			ico: '31322832',
			name: 'SLOVNAFT, a.s.',
			street: 'Vlčie hrdlo 1',
			zip: '82107',
			city: 'Bratislava - mestská časť Ružinov',
			country: 'SK',
			legalForm: 'akciová spoločnosť',
			dic: '2020372640',
			icDph: 'SK7120001713'
		});
	});

	test('rejects malformed IČO before calling the registry', async () => {
		const fetcher = vi.fn<typeof fetch>();
		await expect(lookupIco('abc', fetcher)).rejects.toThrow('8 digits');
		expect(fetcher).not.toHaveBeenCalled();
	});

	test('searches ORSF by company name and maps concise registry results', async () => {
		const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({
			hits: [{ ico: '31322832', name: 'SLOVNAFT, a.s.', city: 'Bratislava', legalForm: 'akciová spoločnosť', status: 'aktívna' }]
		})));

		await expect(searchCompanies('slovnaft', fetcher)).resolves.toEqual([
			{ ico: '31322832', name: 'SLOVNAFT, a.s.', city: 'Bratislava', legalForm: 'akciová spoločnosť', status: 'aktívna' }
		]);
		expect(fetcher.mock.calls[0][0].toString()).toContain('/search?q=slovnaft');
	});
});
