import { nanoid } from 'nanoid';
import type { Customer } from '$lib/domain/types';
import { getDb, nowISO } from '../db';

interface CustomerRow {
	id: string;
	name: string;
	ico: string;
	dic: string;
	ic_dph: string;
	street: string;
	city: string;
	zip: string;
	country: string;
	email: string;
	phone: string;
	tags: string;
	archived: number;
	created_at: string;
	updated_at: string;
}

function toCustomer(row: CustomerRow): Customer {
	return {
		id: row.id,
		name: row.name,
		ico: row.ico,
		dic: row.dic,
		icDph: row.ic_dph,
		street: row.street,
		city: row.city,
		zip: row.zip,
		country: row.country,
		email: row.email,
		phone: row.phone,
		tags: JSON.parse(row.tags),
		archived: row.archived === 1,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

export type CustomerInput = Omit<Customer, 'id' | 'archived' | 'createdAt' | 'updatedAt'>;

/** SQLite's LIKE only folds ASCII case, so „štúdio“ would never find „Štúdio“. */
function searchable(value: string): string {
	return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function listCustomers(opts: { includeArchived?: boolean; search?: string } = {}): Customer[] {
	const sql = `SELECT * FROM customers ${opts.includeArchived ? '' : 'WHERE archived = 0'}`;
	const customers = (getDb().prepare(sql).all() as CustomerRow[]).map(toCustomer);
	const needle = searchable(opts.search ?? '');
	return customers
		.filter((customer) => searchable(customer.name).includes(needle) || customer.ico.includes(needle))
		.sort((a, b) => a.name.localeCompare(b.name, 'sk'));
}

export function getCustomer(id: string): Customer | null {
	const row = getDb().prepare('SELECT * FROM customers WHERE id = ?').get(id) as
		| CustomerRow
		| undefined;
	return row ? toCustomer(row) : null;
}

export function createCustomer(input: CustomerInput): Customer {
	const now = nowISO();
	const id = nanoid();
	getDb()
		.prepare(
			`INSERT INTO customers (id, name, ico, dic, ic_dph, street, city, zip, country, email, phone, tags, archived, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
		)
		.run(
			id,
			input.name,
			input.ico,
			input.dic,
			input.icDph,
			input.street,
			input.city,
			input.zip,
			input.country,
			input.email,
			input.phone,
			JSON.stringify(input.tags),
			now,
			now
		);
	return getCustomer(id)!;
}

export function updateCustomer(id: string, input: CustomerInput): Customer | null {
	getDb()
		.prepare(
			`UPDATE customers SET name = ?, ico = ?, dic = ?, ic_dph = ?, street = ?, city = ?, zip = ?, country = ?, email = ?, phone = ?, tags = ?, updated_at = ?
			 WHERE id = ?`
		)
		.run(
			input.name,
			input.ico,
			input.dic,
			input.icDph,
			input.street,
			input.city,
			input.zip,
			input.country,
			input.email,
			input.phone,
			JSON.stringify(input.tags),
			nowISO(),
			id
		);
	return getCustomer(id);
}

export function setCustomerArchived(id: string, archived: boolean): void {
	getDb()
		.prepare('UPDATE customers SET archived = ?, updated_at = ? WHERE id = ?')
		.run(archived ? 1 : 0, nowISO(), id);
}
