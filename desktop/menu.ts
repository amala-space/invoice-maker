/**
 * Slovak application menu. Electron's built-in roles carry English labels, so every
 * item states its own; the roles stay for native behaviour and shortcuts.
 */
export interface DesktopMenuActions {
	checkForUpdates(): void | Promise<void>;
	showAbout(): void | Promise<void>;
}

export interface MenuItemTemplate {
	label?: string;
	role?: string;
	type?: 'separator';
	accelerator?: string;
	click?: () => void;
	submenu?: MenuItemTemplate[];
}

export function createSlovakMenuTemplate(actions: DesktopMenuActions): MenuItemTemplate[] {
	return [
		{
			label: 'Súbor',
			submenu: [
				{ label: 'Zavrieť okno', role: 'close' },
				{ type: 'separator' },
				{ label: 'Ukončiť', role: 'quit' }
			]
		},
		{
			label: 'Upraviť',
			submenu: [
				{ label: 'Späť', role: 'undo' },
				{ label: 'Znova', role: 'redo' },
				{ type: 'separator' },
				{ label: 'Vystrihnúť', role: 'cut' },
				{ label: 'Kopírovať', role: 'copy' },
				{ label: 'Prilepiť', role: 'paste' },
				{ label: 'Vybrať všetko', role: 'selectAll' }
			]
		},
		{
			label: 'Zobraziť',
			submenu: [
				{ label: 'Obnoviť', role: 'reload' },
				{ type: 'separator' },
				{ label: 'Priblížiť', role: 'zoomIn' },
				{ label: 'Oddialiť', role: 'zoomOut' },
				{ label: 'Pôvodná veľkosť', role: 'resetZoom' },
				{ type: 'separator' },
				{ label: 'Celá obrazovka', role: 'togglefullscreen' }
			]
		},
		{
			label: 'Pomocník',
			submenu: [
				{ label: 'Skontrolovať aktualizácie…', click: () => void actions.checkForUpdates() },
				{ type: 'separator' },
				{ label: 'O aplikácii InvoiceOS', click: () => void actions.showAbout() }
			]
		}
	];
}
