import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backupTo, getDb, todayISO } from '$lib/server/db';
import type { RequestHandler } from './$types';

/** Full database copy for the user to keep on another disk. */
export const GET: RequestHandler = () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceos-backup-'));
	try {
		const file = path.join(dir, 'invoiceos.db');
		backupTo(getDb(), file);
		return new Response(new Uint8Array(fs.readFileSync(file)), {
			headers: {
				'content-type': 'application/octet-stream',
				'content-disposition': `attachment; filename="invoiceos-zaloha-${todayISO()}.db"`,
				'cache-control': 'no-store'
			}
		});
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
};
