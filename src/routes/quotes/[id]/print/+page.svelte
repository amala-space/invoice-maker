<script lang="ts">
	import { calcLineNetCents } from '$lib/domain/invoice-calc';
	import { formatDate } from '$lib/domain/dates';
	let { data } = $props();
	const quote = $derived(data.quote);
	const supplier = $derived(quote.supplierSnapshot!);
	const customer = $derived(quote.customerSnapshot!);
	function money(cents: number) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency: quote.currency }).format(cents / 100); }
	function address(party: { street: string; zip: string; city: string; country: string }) { return [party.street, [party.zip, party.city].filter(Boolean).join(' '), party.country].filter(Boolean); }
</script>

<svelte:head><title>Cenová ponuka {quote.number}</title></svelte:head>

<div class="print-actions mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button class="btn-primary" onclick={() => window.print()}>Tlačiť</button><a class="btn-secondary" href={`/quotes/${quote.id}`}>Späť</a></div>
<article class="invoice mx-auto min-h-[297mm] max-w-[210mm] bg-white p-8 text-[13px] text-slate-900 shadow-sm sm:p-12">
	<header class="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-8"><div><h1 class="text-4xl font-black tracking-tight">CENOVÁ PONUKA</h1></div><div class="text-right"><p class="text-xs uppercase text-slate-500">Číslo cenovej ponuky</p><p class="text-2xl font-black">{quote.number}</p></div></header>
	<section class="grid grid-cols-2 gap-10 py-8"><div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Dodávateľ</p><h2 class="text-lg font-bold">{supplier.name}</h2>{#each address(supplier) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3"><span>IČO:</span><strong>{supplier.ico}</strong><span>DIČ:</span><span>{supplier.dic}</span>{#if supplier.icDph}<span>IČ DPH:</span><span>{supplier.icDph}</span>{/if}</div></div><div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Odberateľ</p><h2 class="text-lg font-bold">{customer.name}</h2>{#each address(customer) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3">{#if customer.ico}<span>IČO:</span><strong>{customer.ico}</strong>{/if}{#if customer.dic}<span>DIČ:</span><span>{customer.dic}</span>{/if}{#if customer.icDph}<span>IČ DPH:</span><span>{customer.icDph}</span>{/if}</div></div></section>
	<section class="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4"><div><p class="text-xs text-slate-500">Vystavenie</p><strong>{formatDate(quote.issueDate)}</strong></div><div><p class="text-xs text-slate-500">Platná do</p><strong>{formatDate(quote.validUntil)}</strong></div></section>
	<table class="mt-8 w-full border-collapse"><thead><tr class="border-b-2 border-slate-900 text-left text-xs uppercase text-slate-500"><th class="py-3">Popis</th><th class="py-3 text-right">Množstvo</th><th class="py-3 text-right">Cena</th><th class="py-3 text-right">Zľava</th><th class="py-3 text-right">DPH</th><th class="py-3 text-right">Spolu</th></tr></thead><tbody>{#each quote.items as item}<tr class="border-b border-slate-200"><td class="py-3 font-semibold">{item.description}</td><td class="py-3 text-right">{item.quantity} {item.unit}</td><td class="py-3 text-right">{money(item.unitPriceCents)}</td><td class="py-3 text-right">{item.discountPct} %</td><td class="py-3 text-right">{quote.vatMode === 'non_vat' ? '—' : `${item.vatRate} %`}</td><td class="py-3 text-right font-bold">{money(calcLineNetCents(item))}</td></tr>{/each}</tbody></table>
	<div class="mt-8 grid grid-cols-[1fr_18rem] gap-10"><div>{#if quote.vatMode === 'non_vat'}<p class="font-bold">Nie je platiteľ DPH</p>{:else if quote.vatMode === 'reverse_charge'}<p class="font-bold">Prenesenie daňovej povinnosti</p>{/if}{#if quote.note}<p class="mt-4 whitespace-pre-wrap text-slate-600">{quote.note}</p>{/if}</div><dl class="grid gap-2"><div class="flex justify-between"><dt>Základ</dt><dd>{money(quote.totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>DPH</dt><dd>{money(quote.totals.vatCents)}</dd></div><div class="flex justify-between border-t-2 border-slate-900 pt-3 text-xl font-black"><dt>CELKOM</dt><dd>{money(quote.totals.totalCents)}</dd></div></dl></div>
	{#if quote.totals.recap.length}<section class="mt-8"><p class="mb-2 text-xs font-bold uppercase text-slate-500">Rekapitulácia DPH</p><table class="w-full text-right"><thead><tr class="bg-slate-50"><th class="p-2">Sadzba</th><th class="p-2">Základ</th><th class="p-2">DPH</th><th class="p-2">Spolu</th></tr></thead><tbody>{#each quote.totals.recap as row}<tr><td class="p-2">{row.rate} %</td><td class="p-2">{money(row.baseCents)}</td><td class="p-2">{money(row.vatCents)}</td><td class="p-2">{money(row.totalCents)}</td></tr>{/each}</tbody></table></section>{/if}
</article>

<style>
	@media print {
		:global(.app-chrome), .print-actions { display: none !important; }
		:global(body) { background: #fff !important; }
		:global(main) { max-width: none !important; padding: 0 !important; }
		:global(.app-shell) { min-height: 0 !important; padding: 0 !important; }
		.invoice { min-height: 0 !important; max-width: none !important; box-shadow: none; padding: 12mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
		/* A long document continues with the same margins, without cutting a row or block in half. */
		.invoice tr, .invoice section, .invoice dl { break-inside: avoid; }
		@page { size: A4; margin: 0; }
	}
</style>
