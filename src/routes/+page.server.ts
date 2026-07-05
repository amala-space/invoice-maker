import { todayISO } from '$lib/server/db';
import { getDashboardStats } from '$lib/server/repos/invoices';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ stats: getDashboardStats(todayISO()), today: todayISO() });
