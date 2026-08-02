/**
 * Slovak display format for a stored ISO date: 2026-08-02 → 2. 8. 2026.
 * Storage and form inputs stay ISO — `<input type="date">` requires it, and its
 * on-screen format is chosen by the browser locale, not by the page.
 */
export function formatDate(value: string): string {
	const iso = value.slice(0, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return value;
	const [year, month, day] = iso.split('-').map(Number);
	// Noon UTC keeps the calendar day stable in every timezone.
	return new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', year: 'numeric' })
		.format(new Date(Date.UTC(year, month - 1, day, 12)));
}
