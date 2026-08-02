import { describe, expect, test } from 'vitest';
import { formatDate } from './dates';

describe('formatDate', () => {
	test('renders ISO dates in Slovak day-month-year order', () => {
		expect(formatDate('2026-08-02')).toBe('2. 8. 2026');
		expect(formatDate('2026-12-31')).toBe('31. 12. 2026');
	});

	test('accepts a timestamp and keeps the calendar day', () => {
		expect(formatDate('2026-08-02T23:30:00.000Z')).toBe('2. 8. 2026');
	});

	test('passes through anything that is not an ISO date', () => {
		expect(formatDate('')).toBe('');
		expect(formatDate('neznáme')).toBe('neznáme');
	});
});
