<script lang="ts">
	import { formatDate } from '$lib/domain/dates';
	let { data } = $props();
	let filter = $state('all');
	const visible = $derived(data.quotes.filter((quote) => filter === 'all' || quote.status === filter));
	function label(status: string) {
		return ({ draft: 'Koncept', issued: 'Vystavená', accepted: 'Prijatá', rejected: 'Zamietnutá', expired: 'Expirovaná' } as Record<string, string>)[status];
	}
	function money(cents: number, currency: string) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency }).format(cents / 100); }
</script>

<div class="mb-6 flex items-start justify-between gap-4"><div><h1 class="page-title">Cenové ponuky</h1><p class="muted mt-1">Nezáväzné ponuky pripravené pre zákazníkov.</p></div><a class="btn-primary" href="/quotes/new">+ Nová ponuka</a></div>
<div class="mb-4 flex gap-2 overflow-x-auto pb-1">{#each [['all', 'Všetky'], ['draft', 'Koncepty'], ['issued', 'Vystavené'], ['accepted', 'Prijaté'], ['rejected', 'Zamietnuté'], ['expired', 'Expirované']] as choice}<button onclick={() => filter = choice[0]} class={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${filter === choice[0] ? 'bg-indigo-600 text-white' : 'border border-slate-300 bg-white text-slate-600'}`}>{choice[1]}</button>{/each}</div>
<div class="grid gap-3">{#each visible as quote}<a href={`/quotes/${quote.id}`} class="card grid gap-3 transition hover:border-indigo-300 sm:grid-cols-[1fr_auto_auto] sm:items-center"><div><p class="font-bold">{quote.number || 'Nový koncept'}</p><p class="muted">{quote.customerSnapshot?.name || 'Zákazník bude uložený pri vystavení'} · platí do {formatDate(quote.validUntil)}</p></div><span class="w-fit rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">{label(quote.status)}</span><strong class="sm:text-right">{money(quote.totals.totalCents, quote.currency)}</strong></a>{:else}<div class="card text-center text-slate-500">Žiadne cenové ponuky v tomto filtri.</div>{/each}</div>
