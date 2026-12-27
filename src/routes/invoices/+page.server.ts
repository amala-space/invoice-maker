import { todayISO } from '$lib/server/db';
import { listInvoices } from '$lib/server/repos/invoices';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ invoices: listInvoices(), today: todayISO() });
