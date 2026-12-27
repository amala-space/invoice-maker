import type { Invoice } from './types';

/** Past its due date and still owed. A credit note is never a receivable, so never overdue. */
export function isOverdue(
	invoice: Pick<Invoice, 'status' | 'dueDate' | 'correctsInvoiceId'>,
	today: string
): boolean {
	return invoice.status === 'issued' && !invoice.correctsInvoiceId && invoice.dueDate < today;
}

/** 1 faktúra, 2–4 faktúry, 5 a viac faktúr. */
export function invoiceCountLabel(count: number): string {
	return `${count} ${count === 1 ? 'faktúra' : count >= 2 && count <= 4 ? 'faktúry' : 'faktúr'}`;
}
