import { describe, expect, test } from 'vitest';
import { documentProblem, parseCustomerSelection } from './forms';

describe('invoice customer selection', () => {
	test('accepts a saved customer id', () => {
		const data = new FormData();
		data.set('customerId', 'saved-id');
		expect(parseCustomerSelection(data)).toEqual({ customerId: 'saved-id', customerSnapshot: null });
	});

	test('accepts a complete registry snapshot without an id', () => {
		const data = new FormData();
		data.set('customerSnapshot', JSON.stringify({
			name: 'SLOVNAFT, a.s.', ico: '31322832', dic: '2020372640', icDph: '',
			street: 'Vlčie hrdlo 1', city: 'Bratislava', zip: '82107', country: 'SK',
			email: '', phone: '', tags: []
		}));
		expect(parseCustomerSelection(data)).toMatchObject({
			customerId: null,
			customerSnapshot: { name: 'SLOVNAFT, a.s.', ico: '31322832' }
		});
	});

	test('rejects malformed registry snapshot JSON', () => {
		const data = new FormData();
		data.set('customerSnapshot', '{"name":"No Ico"}');
		expect(() => parseCustomerSelection(data)).toThrow('customer');
	});
});

describe('document rows and dates', () => {
	const dates = { issueDate: 'Dátum vystavenia' };
	function form(row: Record<string, string> = {}, issueDate = '2026-12-27'): FormData {
		const data = new FormData();
		data.set('issueDate', issueDate);
		const values = { itemDescription: 'Práca', itemQuantity: '1', itemPrice: '10', itemDiscount: '0', itemVatRate: '23', ...row };
		for (const [key, value] of Object.entries(values)) data.append(key, value);
		return data;
	}

	test('accepts a complete row and a negative price on a credit note', () => {
		expect(documentProblem(form(), dates)).toBeNull();
		expect(documentProblem(form({ itemPrice: '-10' }), dates)).toBeNull();
	});

	test.each([
		[{ itemDescription: '' }, 'popis'],
		[{ itemDescription: '', itemPrice: '0' }, 'aspoň jednu'],
		[{ itemQuantity: '0' }, 'množstvo'],
		[{ itemPrice: '' }, 'cenu'],
		[{ itemDiscount: '120' }, 'zľava'],
		[{ itemVatRate: '-1' }, 'DPH']
	])('rejects %o', (row, message) => {
		expect(documentProblem(form(row), dates)).toContain(message);
	});

	test('rejects missing and impossible dates', () => {
		expect(documentProblem(form({}, ''), dates)).toContain('Dátum vystavenia');
		expect(documentProblem(form({}, '2026-02-31'), dates)).toContain('Dátum vystavenia');
	});
});
