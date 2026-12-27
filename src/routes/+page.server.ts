import { todayISO } from '$lib/server/db';
import { getDashboardStats } from '$lib/server/repos/invoices';
import { getInvoiceDefaults } from '$lib/server/repos/settings';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ stats: getDashboardStats(todayISO(), getInvoiceDefaults().currency), today: todayISO() });
