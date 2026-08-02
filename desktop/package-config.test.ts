import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('electron-builder configuration', () => {
	it('packages an NSIS installer with public GitHub Releases updates and the native SQLite binding unpacked', async () => {
		const config = await readFile(new URL('../electron-builder.yml', import.meta.url), 'utf8');

		expect(config).toContain('appId: space.amala.invoiceos');
		expect(config).toContain('productName: InvoiceOS');
		expect(config).toContain('artifactName: ${productName}-Setup-${version}-${arch}.${ext}');
		expect(config).toContain('target: nsis');
		expect(config).toContain('owner: amala-space');
		expect(config).toContain('repo: invoice-maker');
		expect(config).toContain('node_modules/better-sqlite3/**');
		expect(config).toContain('build/**/*');
		expect(config).toContain('dist-electron/**/*');
	});
});
