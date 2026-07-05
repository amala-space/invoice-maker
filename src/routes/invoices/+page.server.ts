import { listInvoices } from '$lib/server/repos/invoices';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ invoices: listInvoices() });
