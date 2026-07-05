import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { invoicePdfPath } from './pdf';

let dir: string;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-pdf-'));
	process.env.DATA_DIR = dir;
});
afterEach(() => {
	delete process.env.DATA_DIR;
	fs.rmSync(dir, { recursive: true, force: true });
});

test('stores PDFs under the data folder with a filesystem-safe invoice number', () => {
	const result = invoicePdfPath('FA-2026/001');
	expect(result).toBe(path.join(dir, 'pdfs', 'FA-2026-001.pdf'));
	expect(fs.statSync(path.dirname(result)).isDirectory()).toBe(true);
});
