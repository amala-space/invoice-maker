import { describe, expect, it, vi } from 'vitest';
import { createSlovakMenuTemplate } from './menu';

describe('Slovak desktop menu', () => {
	it('exposes Slovak menus and invokes its Help actions', () => {
		const checkForUpdates = vi.fn();
		const showAbout = vi.fn();
		const template = createSlovakMenuTemplate({ checkForUpdates, showAbout });

		expect(template.map((item) => item.label)).toEqual(['Súbor', 'Upraviť', 'Zobraziť', 'Pomocník']);

		const helpItems = template[3].submenu;
		expect(helpItems?.map((item) => item.label)).toEqual([
			'Skontrolovať aktualizácie…',
			undefined,
			'O aplikácii InvoiceOS'
		]);

		helpItems?.[0].click?.();
		helpItems?.[2].click?.();

		expect(checkForUpdates).toHaveBeenCalledOnce();
		expect(showAbout).toHaveBeenCalledOnce();
	});
});
