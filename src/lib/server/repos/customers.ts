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

export function listCustomers(opts: { includeArchived?: boolean; search?: string } = {}): Customer[] {
	const where: string[] = [];
	const params: unknown[] = [];
	if (!opts.includeArchived) where.push('archived = 0');
	if (opts.search) {
		where.push('(name LIKE ? OR ico LIKE ?)');
		params.push(`%${opts.search}%`, `%${opts.search}%`);
	}
	const sql = `SELECT * FROM customers ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name COLLATE NOCASE`;
	return (getDb().prepare(sql).all(...params) as CustomerRow[]).map(toCustomer);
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
