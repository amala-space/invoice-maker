import { listQuotes } from '$lib/server/repos/quotes';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ quotes: listQuotes() });
