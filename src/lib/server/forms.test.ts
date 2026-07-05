import { describe, expect, test } from 'vitest';
import { parseCustomerSelection } from './forms';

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
