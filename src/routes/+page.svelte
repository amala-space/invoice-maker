<script lang="ts">
	import { invoiceCountLabel, isOverdue } from '$lib/domain/invoice-status';
	let { data } = $props();
	const stats = $derived(data.stats);
	function money(cents: number, currency = stats.currency) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency }).format(cents / 100); }
	function invoiceStatus(invoice: (typeof stats.recentInvoices)[number]) {
		if (invoice.status === 'cancelled') return 'Stornovaná';
		if (isOverdue(invoice, data.today)) return 'Po splatnosti';
		return invoice.status === 'paid' ? 'Uhradená' : invoice.status === 'issued' ? 'Vystavená' : 'Koncept';
	}
</script>

<div class="mb-8 flex flex-wrap items-start justify-between gap-4"><div><p class="text-sm font-semibold text-indigo-600">Vitajte v InvoiceOS</p><h1 class="page-title mt-1">Finančný prehľad</h1><p class="muted mt-1">Čo čaká na úhradu a ako sa darí fakturácii.</p></div><a class="btn-primary" href="/invoices/new">+ Vystaviť faktúru</a></div>

<section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
	<article class="card"><p class="text-sm font-semibold text-slate-500">Neuhradené</p><p class="mt-2 text-3xl font-black tracking-tight">{money(stats.unpaidCents)}</p><a href="/invoices" class="mt-3 inline-block text-sm font-semibold text-indigo-600">Zobraziť faktúry →</a></article>
	<article class={`card ${stats.overdueCount ? 'border-rose-200 bg-rose-50/50' : ''}`}><p class="text-sm font-semibold text-slate-500">Po splatnosti</p><p class={`mt-2 text-3xl font-black tracking-tight ${stats.overdueCount ? 'text-rose-700' : ''}`}>{money(stats.overdueCents)}</p><p class="mt-3 text-sm text-slate-500">{invoiceCountLabel(stats.overdueCount)}</p></article>
	<article class="card"><p class="text-sm font-semibold text-slate-500">Fakturácia tento mesiac</p><p class="mt-2 text-3xl font-black tracking-tight">{money(stats.revenueMonthCents)}</p><p class="mt-3 text-sm text-slate-500">Podľa dátumu vystavenia</p></article>
	<article class="card"><p class="text-sm font-semibold text-slate-500">Fakturácia tento rok</p><p class="mt-2 text-3xl font-black tracking-tight">{money(stats.revenueYearCents)}</p><p class="mt-3 text-sm text-slate-500">Celková hodnota dokladov</p></article>
</section>

{#if stats.hasOtherCurrencies}<p class="muted mt-3">Súčty zahŕňajú iba faktúry v mene {stats.currency}.</p>{/if}
<div class="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
	<section class="card"><div class="mb-4 flex items-center justify-between"><h2 class="text-lg font-bold">Posledné faktúry</h2><a class="text-sm font-semibold text-indigo-600" href="/invoices">Všetky</a></div>
		{#if stats.recentInvoices.length}<div class="divide-y divide-slate-100">{#each stats.recentInvoices as invoice}<a class="grid gap-1 py-3 transition hover:text-indigo-700 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-5" href={`/invoices/${invoice.id}`}><div><p class="font-semibold">{invoice.number || 'Nový koncept'}</p><p class="text-xs text-slate-500">{invoice.customerSnapshot?.name || 'Nevystavená faktúra'}</p></div><span class="text-xs font-semibold text-slate-500">{invoiceStatus(invoice)}</span><strong class="sm:text-right">{money(invoice.totals.totalCents, invoice.currency)}</strong></a>{/each}</div>
		{:else}<div class="rounded-xl bg-slate-50 p-8 text-center"><p class="font-semibold">Zatiaľ žiadne faktúry</p><p class="muted mt-1">Prvá faktúra je pár kliknutí ďaleko.</p><a class="btn-primary mt-4" href="/invoices/new">Vytvoriť prvú faktúru</a></div>{/if}
	</section>
	<section class="card"><h2 class="mb-4 text-lg font-bold">Najväčší zákazníci</h2>{#if stats.topCustomers.length}<div class="grid gap-4">{#each stats.topCustomers as customer, index}<div class="grid grid-cols-[2rem_1fr_auto] items-center gap-3"><span class="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">{index + 1}</span><div><p class="font-semibold">{customer.name}</p><p class="text-xs text-slate-500">{invoiceCountLabel(customer.invoiceCount)}</p></div><strong>{money(customer.totalCents)}</strong></div>{/each}</div>{:else}<p class="muted">Poradie sa zobrazí po vystavení faktúr.</p>{/if}</section>
</div>
