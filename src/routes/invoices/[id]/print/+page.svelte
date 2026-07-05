<script lang="ts">
	let { data } = $props();
	const invoice = $derived(data.invoice);
	const supplier = $derived(invoice.supplierSnapshot!);
	const customer = $derived(invoice.customerSnapshot!);
	function money(cents: number) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency: invoice.currency }).format(cents / 100); }
	function address(party: { street: string; zip: string; city: string; country: string }) { return [party.street, [party.zip, party.city].filter(Boolean).join(' '), party.country].filter(Boolean); }
</script>

<svelte:head><title>Faktúra {invoice.number}</title></svelte:head>

<div class="print-actions mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button class="btn-primary" onclick={() => window.print()}>Tlačiť</button><a class="btn-secondary" href={`/invoices/${invoice.id}`}>Späť</a></div>
<article class="invoice mx-auto min-h-[297mm] max-w-[210mm] bg-white p-8 text-[13px] text-slate-900 shadow-sm sm:p-12">
	<header class="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-8">
		<div><p class="text-xs font-bold uppercase tracking-[.2em] text-indigo-700">InvoiceOS</p><h1 class="mt-2 text-4xl font-black tracking-tight">FAKTÚRA <span class="block text-base font-medium text-slate-500">INVOICE</span></h1></div>
		<div class="text-right"><p class="text-xs uppercase text-slate-500">Číslo faktúry / Invoice no.</p><p class="text-2xl font-black">{invoice.number}</p><p class="mt-2 text-xs text-slate-500">Variabilný symbol / Variable symbol</p><p class="font-bold">{invoice.variableSymbol}</p></div>
	</header>

	<section class="grid grid-cols-2 gap-10 py-8">
		<div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Dodávateľ / Supplier</p><h2 class="text-lg font-bold">{supplier.name}</h2>{#each address(supplier) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3"><span>IČO:</span><strong>{supplier.ico}</strong><span>DIČ:</span><span>{supplier.dic}</span>{#if supplier.icDph}<span>IČ DPH:</span><span>{supplier.icDph}</span>{/if}</div></div>
		<div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Odberateľ / Customer</p><h2 class="text-lg font-bold">{customer.name}</h2>{#each address(customer) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3"><span>IČO:</span><strong>{customer.ico}</strong><span>DIČ:</span><span>{customer.dic}</span>{#if customer.icDph}<span>IČ DPH:</span><span>{customer.icDph}</span>{/if}</div></div>
	</section>

	<section class="grid grid-cols-3 gap-4 rounded-xl bg-slate-50 p-4"><div><p class="text-xs text-slate-500">Vystavenie / Issued</p><strong>{invoice.issueDate}</strong></div><div><p class="text-xs text-slate-500">Dodanie / Delivery</p><strong>{invoice.deliveryDate}</strong></div><div><p class="text-xs text-slate-500">Splatnosť / Due</p><strong>{invoice.dueDate}</strong></div></section>

	<table class="mt-8 w-full border-collapse"><thead><tr class="border-b-2 border-slate-900 text-left text-xs uppercase text-slate-500"><th class="py-3">Popis / Description</th><th class="py-3 text-right">Množstvo / Qty</th><th class="py-3 text-right">Cena / Price</th><th class="py-3 text-right">Zľava</th><th class="py-3 text-right">DPH</th><th class="py-3 text-right">Spolu</th></tr></thead><tbody>{#each invoice.items as item}<tr class="border-b border-slate-200"><td class="py-3 font-semibold">{item.description}</td><td class="py-3 text-right">{item.quantity} {item.unit}</td><td class="py-3 text-right">{money(item.unitPriceCents)}</td><td class="py-3 text-right">{item.discountPct} %</td><td class="py-3 text-right">{invoice.vatMode === 'non_vat' ? '—' : `${item.vatRate} %`}</td><td class="py-3 text-right font-bold">{money(Math.round(item.quantity * item.unitPriceCents * (1 - item.discountPct / 100)))}</td></tr>{/each}</tbody></table>

	<div class="mt-8 grid grid-cols-[1fr_18rem] gap-10">
		<div>{#if invoice.vatMode === 'non_vat'}<p class="font-bold">Nie je platiteľ DPH / Not a VAT payer</p>{:else if invoice.vatMode === 'reverse_charge'}<p class="font-bold">Prenesenie daňovej povinnosti / Reverse charge</p>{/if}{#if invoice.note}<p class="mt-4 whitespace-pre-wrap text-slate-600">{invoice.note}</p>{/if}</div>
		<dl class="grid gap-2"><div class="flex justify-between"><dt>Základ / Subtotal</dt><dd>{money(invoice.totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>DPH / VAT</dt><dd>{money(invoice.totals.vatCents)}</dd></div><div class="flex justify-between border-t-2 border-slate-900 pt-3 text-xl font-black"><dt>CELKOM</dt><dd>{money(invoice.totals.totalCents)}</dd></div>{#if invoice.paidCents}<div class="flex justify-between text-emerald-700"><dt>Uhradené</dt><dd>-{money(invoice.paidCents)}</dd></div>{/if}</dl>
	</div>

	{#if invoice.totals.recap.length}<section class="mt-8"><p class="mb-2 text-xs font-bold uppercase text-slate-500">Rekapitulácia DPH / VAT summary</p><table class="w-full text-right"><thead><tr class="bg-slate-50"><th class="p-2">Sadzba</th><th class="p-2">Základ</th><th class="p-2">DPH</th><th class="p-2">Spolu</th></tr></thead><tbody>{#each invoice.totals.recap as row}<tr><td class="p-2">{row.rate} %</td><td class="p-2">{money(row.baseCents)}</td><td class="p-2">{money(row.vatCents)}</td><td class="p-2">{money(row.totalCents)}</td></tr>{/each}</tbody></table></section>{/if}

	<section class="mt-10 flex items-end justify-between gap-8 border-t border-slate-300 pt-6"><div><p class="text-xs font-bold uppercase text-slate-500">Platobné údaje / Payment</p><p class="mt-2">IBAN: <strong>{supplier.iban}</strong></p>{#if supplier.bic}<p>BIC/SWIFT: {supplier.bic}</p>{/if}<p>Na úhradu / Amount due: <strong>{money(data.remainingCents)}</strong></p></div>{#if data.paymentQr}<img class="h-32 w-32" src={data.paymentQr} alt="PAY by square QR" />{/if}</section>
</article>

<style>
	@media print {
		:global(header), :global(nav), .print-actions { display: none !important; }
		:global(main) { max-width: none !important; padding: 0 !important; }
		.invoice { min-height: auto; max-width: none; box-shadow: none; padding: 12mm; }
		@page { size: A4; margin: 0; }
	}
</style>
