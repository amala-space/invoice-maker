import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

let db: Database.Database | null = null;

/** All user data lives here: SQLite DB, generated PDFs, logo. User-visible folder. */
export function dataDir(): string {
	return process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve('data');
}

export function getDb(): Database.Database {
	if (db) {
		backupDaily(db);
		return db;
	}
	const dir = dataDir();
	fs.mkdirSync(dir, { recursive: true });
	db = new Database(path.join(dir, 'invoiceos.db'));
	db.pragma('journal_mode = WAL');
	db.pragma('foreign_keys = ON');
	backupBeforeMigration(db);
	migrate(db);
	backupDaily(db);
	return db;
}

/** Close and forget the handle so the next getDb() reopens (tests switch DATA_DIR). */
export function closeDb(): void {
	db?.close();
	db = null;
	lastBackupDay = '';
}

const MIGRATIONS: string[] = [
	`
	CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

	CREATE TABLE customers (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		ico TEXT NOT NULL DEFAULT '',
		dic TEXT NOT NULL DEFAULT '',
		ic_dph TEXT NOT NULL DEFAULT '',
		street TEXT NOT NULL DEFAULT '',
		city TEXT NOT NULL DEFAULT '',
		zip TEXT NOT NULL DEFAULT '',
		country TEXT NOT NULL DEFAULT 'SK',
		email TEXT NOT NULL DEFAULT '',
		phone TEXT NOT NULL DEFAULT '',
		tags TEXT NOT NULL DEFAULT '[]',
		archived INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);

	CREATE TABLE invoices (
		id TEXT PRIMARY KEY,
		number TEXT UNIQUE,
		status TEXT NOT NULL DEFAULT 'draft',
		customer_id TEXT NOT NULL REFERENCES customers(id),
		customer_snapshot TEXT,
		supplier_snapshot TEXT,
		currency TEXT NOT NULL DEFAULT 'EUR',
		issue_date TEXT NOT NULL DEFAULT '',
		due_date TEXT NOT NULL DEFAULT '',
		delivery_date TEXT NOT NULL DEFAULT '',
		vat_mode TEXT NOT NULL DEFAULT 'vat',
		items TEXT NOT NULL DEFAULT '[]',
		note TEXT NOT NULL DEFAULT '',
		variable_symbol TEXT NOT NULL DEFAULT '',
		totals TEXT NOT NULL DEFAULT '{}',
		paid_cents INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE INDEX idx_invoices_status ON invoices(status);
	CREATE INDEX idx_invoices_customer ON invoices(customer_id);

	CREATE TABLE payments (
		id TEXT PRIMARY KEY,
		invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
		amount_cents INTEGER NOT NULL,
		date TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT ''
	);
	CREATE INDEX idx_payments_invoice ON payments(invoice_id);
	`,
	`
	CREATE TABLE invoices_new (
		id TEXT PRIMARY KEY,
		number TEXT UNIQUE,
		status TEXT NOT NULL DEFAULT 'draft',
		customer_id TEXT REFERENCES customers(id),
		customer_snapshot TEXT,
		supplier_snapshot TEXT,
		currency TEXT NOT NULL DEFAULT 'EUR',
		issue_date TEXT NOT NULL DEFAULT '',
		due_date TEXT NOT NULL DEFAULT '',
		delivery_date TEXT NOT NULL DEFAULT '',
		vat_mode TEXT NOT NULL DEFAULT 'vat',
		items TEXT NOT NULL DEFAULT '[]',
		note TEXT NOT NULL DEFAULT '',
		variable_symbol TEXT NOT NULL DEFAULT '',
		totals TEXT NOT NULL DEFAULT '{}',
		paid_cents INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	INSERT INTO invoices_new SELECT * FROM invoices;

	CREATE TABLE payments_new (
		id TEXT PRIMARY KEY,
		invoice_id TEXT NOT NULL REFERENCES invoices_new(id) ON DELETE CASCADE,
		amount_cents INTEGER NOT NULL,
		date TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT ''
	);
	INSERT INTO payments_new SELECT * FROM payments;
	DROP TABLE payments;
	DROP TABLE invoices;
	ALTER TABLE invoices_new RENAME TO invoices;
	ALTER TABLE payments_new RENAME TO payments;
	CREATE INDEX idx_invoices_status ON invoices(status);
	CREATE INDEX idx_invoices_customer ON invoices(customer_id);
	CREATE INDEX idx_payments_invoice ON payments(invoice_id);
	`,
	`
	ALTER TABLE invoices ADD COLUMN bilingual INTEGER NOT NULL DEFAULT 0;
	`,
	`
	ALTER TABLE invoices ADD COLUMN show_payment_qr INTEGER NOT NULL DEFAULT 1;
	`,
	`
	ALTER TABLE invoices ADD COLUMN corrects_invoice_id TEXT REFERENCES invoices(id);
	ALTER TABLE invoices ADD COLUMN cancelled_at TEXT NOT NULL DEFAULT '';
	ALTER TABLE invoices ADD COLUMN cancel_reason TEXT NOT NULL DEFAULT '';
	CREATE INDEX idx_invoices_corrects ON invoices(corrects_invoice_id);
	`,
	`
	CREATE TABLE IF NOT EXISTS quotes (
		id TEXT PRIMARY KEY,
		number TEXT UNIQUE,
		status TEXT NOT NULL DEFAULT 'draft',
		customer_id TEXT REFERENCES customers(id),
		customer_snapshot TEXT,
		supplier_snapshot TEXT,
		currency TEXT NOT NULL DEFAULT 'EUR',
		issue_date TEXT NOT NULL DEFAULT '',
		valid_until TEXT NOT NULL DEFAULT '',
		vat_mode TEXT NOT NULL DEFAULT 'vat',
		items TEXT NOT NULL DEFAULT '[]',
		note TEXT NOT NULL DEFAULT '',
		totals TEXT NOT NULL DEFAULT '{}',
		converted_invoice_id TEXT UNIQUE REFERENCES invoices(id),
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
	CREATE INDEX IF NOT EXISTS idx_quotes_converted_invoice ON quotes(converted_invoice_id);
	`,
	`
	ALTER TABLE invoices ADD COLUMN show_register INTEGER NOT NULL DEFAULT 1;
	`
];

const KEPT_DAILY_BACKUPS = 30;
let lastBackupDay = '';

function backupDir(): string {
	return path.join(dataDir(), 'backups');
}

/** Consistent single-file copy of the live database, including changes still in the WAL. */
export function backupTo(database: Database.Database, target: string): void {
	fs.mkdirSync(path.dirname(target), { recursive: true });
	const partial = `${target}.partial`;
	fs.rmSync(partial, { force: true });
	database.prepare('VACUUM INTO ?').run(partial);
	fs.renameSync(partial, target);
}

/** An upgrade must not touch the only copy of someone's accounting, so a failure here stops it. */
function backupBeforeMigration(database: Database.Database): void {
	const version = database.pragma('user_version', { simple: true }) as number;
	if (version === 0 || version >= MIGRATIONS.length) return;
	const stamp = nowISO().replace(/[:.]/g, '-');
	backupTo(database, path.join(backupDir(), `pred-aktualizaciou-v${version}-${stamp}.db`));
}

/** One backup per day of use, newest 30 kept. A failed backup is logged and never blocks work. */
function backupDaily(database: Database.Database): void {
	const today = todayISO();
	if (lastBackupDay === today || database.inTransaction) return;
	lastBackupDay = today;
	try {
		const target = path.join(backupDir(), `invoiceos-${today}.db`);
		if (!fs.existsSync(target)) backupTo(database, target);
		const daily = fs
			.readdirSync(backupDir())
			.filter((name) => /^invoiceos-\d{4}-\d{2}-\d{2}\.db$/.test(name))
			.sort();
		for (const name of daily.slice(0, -KEPT_DAILY_BACKUPS)) fs.rmSync(path.join(backupDir(), name));
	} catch (error) {
		console.error('Daily backup failed', error);
	}
}

function migrate(database: Database.Database): void {
	const version = database.pragma('user_version', { simple: true }) as number;
	for (let i = version; i < MIGRATIONS.length; i++) {
		database.transaction(() => {
			database.exec(MIGRATIONS[i]);
			database.pragma(`user_version = ${i + 1}`);
		})();
	}
}

/** Calendar day on the user's clock. UTC would date an invoice yesterday shortly after midnight. */
export function todayISO(now = new Date()): string {
	const month = String(now.getMonth() + 1).padStart(2, '0');
	const day = String(now.getDate()).padStart(2, '0');
	return `${now.getFullYear()}-${month}-${day}`;
}

export function nowISO(): string {
	return new Date().toISOString();
}
