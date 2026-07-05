import { decode } from 'bysquare/pay';
import { describe, expect, test, vi } from 'vitest';
import { lookupIco } from './ico-lookup';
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
	test('searches by IČO, fetches the internal entity id, and maps current values', async () => {
		const fetcher = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ results: [{ id: 42, identifiers: [{ value: '31322832' }] }] }))
			)
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						fullNames: [{ value: 'Starý názov', validTo: '2020-01-01' }, { value: 'SLOVNAFT, a.s.' }],
						addresses: [
							{
								street: 'Vlčie hrdlo',
								buildingNumber: '1',
								postalCodes: ['82412'],
								municipality: { value: 'Bratislava' },
								country: { code: '703' }
							}
						],
						legalForms: [{ value: { value: 'Akciová spoločnosť' } }]
					})
				)
			);

		await expect(lookupIco('31322832', fetcher)).resolves.toEqual({
			ico: '31322832',
			name: 'SLOVNAFT, a.s.',
			street: 'Vlčie hrdlo 1',
			zip: '82412',
			city: 'Bratislava',
			country: 'SK',
			legalForm: 'Akciová spoločnosť'
		});
		expect(fetcher.mock.calls[0][0].toString()).toContain('search?identifier=31322832');
		expect(fetcher.mock.calls[1][0].toString()).toContain('/entity/42');
	});

	test('rejects malformed IČO before calling the registry', async () => {
		const fetcher = vi.fn<typeof fetch>();
		await expect(lookupIco('abc', fetcher)).rejects.toThrow('8 digits');
		expect(fetcher).not.toHaveBeenCalled();
	});
});
