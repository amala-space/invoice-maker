<script lang="ts">
	import { formatDate } from '$lib/domain/dates';
	let { data } = $props();
	let filter = $state('all');
	const today = new Date().toISOString().slice(0, 10);
	const visible = $derived(data.invoices.filter((invoice) => filter === 'all' || status(invoice) === filter));
	function status(invoice: (typeof data.invoices)[number]) { if (invoice.status === 'issued' && invoice.dueDate < today) return 'overdue'; return invoice.status; }
	function label(value: string) { return ({ draft: 'Koncept', issued: 'Vystavená', paid: 'Uhradená', overdue: 'Po splatnosti', cancelled: 'Stornovaná' } as Record<string,string>)[value]; }
	function badge(value: string) {
		if (value === 'cancelled') return 'bg-slate-200 text-slate-700 line-through';
		if (value === 'paid') return 'bg-emerald-100 text-emerald-700';
		if (value === 'overdue') return 'bg-rose-100 text-rose-700';
		return value === 'draft' ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-700';
	}
	function money(cents: number, currency: string) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency }).format(cents / 100); }
</script>
<div class="mb-6 flex items-start justify-between gap-4"><div><h1 class="page-title">Faktúry</h1><p class="muted mt-1">Všetky koncepty, vystavené a uhradené doklady.</p></div><a class="btn-primary" href="/invoices/new">+ Nová</a></div>
<div class="mb-4 flex gap-2 overflow-x-auto pb-1">{#each [['all','Všetky'],['draft','Koncepty'],['issued','Vystavené'],['overdue','Po splatnosti'],['paid','Uhradené'],['cancelled','Stornované']] as choice}<button onclick={() => filter = choice[0]} class={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${filter === choice[0] ? 'bg-indigo-600 text-white' : 'border border-slate-300 bg-white text-slate-600'}`}>{choice[1]}</button>{/each}</div>
<div class="grid gap-3">
{#each visible as invoice}
	<a href={`/invoices/${invoice.id}`} class="card grid gap-3 transition hover:border-indigo-300 sm:grid-cols-[1fr_auto_auto] sm:items-center"><div><p class="font-bold">{invoice.number || 'Nový koncept'}{#if invoice.correctsInvoiceId}<span class="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">Opravná</span>{/if}</p><p class="muted">{invoice.customerSnapshot?.name || 'Zákazník bude uložený pri vystavení'} · {formatDate(invoice.issueDate)}</p></div><span class={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${badge(status(invoice))}`}>{label(status(invoice))}</span><strong class="sm:text-right">{money(invoice.totals.totalCents, invoice.currency)}</strong></a>
{:else}<div class="card text-center text-slate-500">Žiadne faktúry v tomto filtri.</div>{/each}
</div>
