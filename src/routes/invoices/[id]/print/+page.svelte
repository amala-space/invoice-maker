<script lang="ts">
	import { calcLineNetCents } from '$lib/domain/invoice-calc';
	import { formatDate } from '$lib/domain/dates';
	let { data } = $props();
	const invoice = $derived(data.invoice);
	const supplier = $derived(invoice.supplierSnapshot!);
	const customer = $derived(invoice.customerSnapshot!);
	function money(cents: number) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency: invoice.currency }).format(cents / 100); }
	function address(party: { street: string; zip: string; city: string; country: string }) { return [party.street, [party.zip, party.city].filter(Boolean).join(' '), party.country].filter(Boolean); }
	/** Slovak-only unless the invoice is flagged bilingual. */
	const label = $derived((sk: string, en: string) => (invoice.bilingual ? `${sk} / ${en}` : sk));
	const isCredit = $derived(Boolean(invoice.correctsInvoiceId));
	const cancelled = $derived(invoice.status === 'cancelled');
</script>

<svelte:head><title>Faktúra {invoice.number}</title></svelte:head>

<div class="print-actions mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-end gap-2">{#if data.isDraft}<p class="mr-auto rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">Náhľad konceptu — číslo {invoice.number} sa pridelí až pri vystavení.</p>{/if}<button class="btn-primary" onclick={() => window.print()}>Tlačiť</button><a class="btn-secondary" href={`/invoices/${invoice.id}`}>Späť</a></div>
<article class="invoice mx-auto min-h-[297mm] max-w-[210mm] bg-white p-8 text-[13px] text-slate-900 shadow-sm sm:p-12">
	{#if cancelled}<p class="mb-6 border-2 border-slate-900 p-3 text-center text-lg font-black uppercase tracking-[.3em]">{label('STORNOVANÉ', 'CANCELLED')}</p>{/if}
	<header class="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-8">
		<div>{#if data.showBranding}<p class="text-xs font-bold uppercase tracking-[.2em] text-indigo-700">InvoiceOS</p>{/if}<h1 class="mt-2 text-4xl font-black tracking-tight">FAKTÚRA {#if invoice.bilingual}<span class="block text-base font-medium text-slate-500">INVOICE</span>{/if}</h1>{#if isCredit}<p class="mt-2 text-sm font-bold text-indigo-700">{label('OPRAVNÁ FAKTÚRA', 'CREDIT NOTE')}</p>{#if data.corrected}<p class="text-sm text-slate-600">{label('k faktúre', 'to invoice')} {data.corrected.number} {label('zo dňa', 'dated')} {formatDate(data.corrected.issueDate)}</p>{/if}{/if}</div>
		<div class="text-right"><p class="text-xs uppercase text-slate-500">{label('Číslo faktúry', 'Invoice no.')}</p><p class="text-2xl font-black">{invoice.number}</p><p class="mt-2 text-xs text-slate-500">{label('Variabilný symbol', 'Variable symbol')}</p><p class="font-bold">{invoice.variableSymbol}</p></div>
	</header>

	<section class="grid grid-cols-2 gap-10 py-8">
		<div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{label('Dodávateľ', 'Supplier')}</p><h2 class="text-lg font-bold">{supplier.name}</h2>{#each address(supplier) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3"><span>IČO:</span><strong>{supplier.ico}</strong><span>DIČ:</span><span>{supplier.dic}</span>{#if supplier.icDph}<span>IČ DPH:</span><span>{supplier.icDph}</span>{/if}</div>{#if invoice.showRegister && supplier.register?.trim()}<p class="mt-3 whitespace-pre-wrap text-xs text-slate-600">{supplier.register.trim()}</p>{/if}</div>
		<div><p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{label('Odberateľ', 'Customer')}</p><h2 class="text-lg font-bold">{customer.name}</h2>{#each address(customer) as line}<p>{line}</p>{/each}<div class="mt-3 grid grid-cols-[auto_1fr] gap-x-3">{#if customer.ico}<span>IČO:</span><strong>{customer.ico}</strong>{/if}{#if customer.dic}<span>DIČ:</span><span>{customer.dic}</span>{/if}{#if customer.icDph}<span>IČ DPH:</span><span>{customer.icDph}</span>{/if}</div></div>
	</section>

	<section class="grid grid-cols-3 gap-4 rounded-xl bg-slate-50 p-4"><div><p class="text-xs text-slate-500">{label('Vystavenie', 'Issued')}</p><strong>{formatDate(invoice.issueDate)}</strong></div><div><p class="text-xs text-slate-500">{label('Dodanie', 'Delivery')}</p><strong>{formatDate(invoice.deliveryDate)}</strong></div><div><p class="text-xs text-slate-500">{label('Splatnosť', 'Due')}</p><strong>{formatDate(invoice.dueDate)}</strong></div></section>

	<table class="mt-8 w-full border-collapse"><thead><tr class="border-b-2 border-slate-900 text-left text-xs uppercase text-slate-500"><th class="py-3">{label('Popis', 'Description')}</th><th class="py-3 text-right">{label('Množstvo', 'Qty')}</th><th class="py-3 text-right">{label('Cena', 'Price')}</th><th class="py-3 text-right">{label('Zľava', 'Discount')}</th><th class="py-3 text-right">{label('DPH', 'VAT')}</th><th class="py-3 text-right">{label('Spolu', 'Total')}</th></tr></thead><tbody>{#each invoice.items as item}<tr class="border-b border-slate-200"><td class="py-3 font-semibold">{item.description}</td><td class="py-3 text-right">{item.quantity} {item.unit}</td><td class="py-3 text-right">{money(item.unitPriceCents)}</td><td class="py-3 text-right">{item.discountPct} %</td><td class="py-3 text-right">{invoice.vatMode === 'non_vat' ? '—' : `${item.vatRate} %`}</td><td class="py-3 text-right font-bold">{money(calcLineNetCents(item))}</td></tr>{/each}</tbody></table>

	<div class="mt-8 grid grid-cols-[1fr_18rem] gap-10">
		<div>{#if invoice.vatMode === 'non_vat'}<p class="font-bold">{label('Nie je platiteľ DPH', 'Not a VAT payer')}</p>{:else if invoice.vatMode === 'reverse_charge'}<p class="font-bold">{label('Prenesenie daňovej povinnosti', 'Reverse charge')}</p>{/if}{#if invoice.note}<p class="mt-4 whitespace-pre-wrap text-slate-600">{invoice.note}</p>{/if}</div>
		<dl class="grid gap-2"><div class="flex justify-between"><dt>{label('Základ', 'Subtotal')}</dt><dd>{money(invoice.totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>{label('DPH', 'VAT')}</dt><dd>{money(invoice.totals.vatCents)}</dd></div><div class="flex justify-between border-t-2 border-slate-900 pt-3 text-xl font-black"><dt>{label('CELKOM', 'TOTAL')}</dt><dd>{money(invoice.totals.totalCents)}</dd></div>{#if invoice.paidCents}<div class="flex justify-between text-emerald-700"><dt>{label('Uhradené', 'Paid')}</dt><dd>-{money(invoice.paidCents)}</dd></div>{/if}</dl>
	</div>

	{#if invoice.totals.recap.length}<section class="mt-8"><p class="mb-2 text-xs font-bold uppercase text-slate-500">{label('Rekapitulácia DPH', 'VAT summary')}</p><table class="w-full text-right"><thead><tr class="bg-slate-50"><th class="p-2">{label('Sadzba', 'Rate')}</th><th class="p-2">{label('Základ', 'Base')}</th><th class="p-2">{label('DPH', 'VAT')}</th><th class="p-2">{label('Spolu', 'Total')}</th></tr></thead><tbody>{#each invoice.totals.recap as row}<tr><td class="p-2">{row.rate} %</td><td class="p-2">{money(row.baseCents)}</td><td class="p-2">{money(row.vatCents)}</td><td class="p-2">{money(row.totalCents)}</td></tr>{/each}</tbody></table></section>{/if}

	<section class="mt-10 flex items-end justify-between gap-8 border-t border-slate-300 pt-6"><div><p class="text-xs font-bold uppercase text-slate-500">{label('Platobné údaje', 'Payment')}</p><p class="mt-2">IBAN: <strong>{supplier.iban}</strong></p>{#if supplier.bic}<p>BIC/SWIFT: {supplier.bic}</p>{/if}<p>{label('Na úhradu', 'Amount due')}: <strong>{money(data.remainingCents)}</strong></p></div>{#if data.paymentQr}<img class="h-32 w-32" src={data.paymentQr} alt="PAY by square QR" />{/if}</section>
</article>

<style>
	@media print {
		/* Only the app shell is hidden — the invoice has its own <header>, which must print. */
		:global(.app-chrome), .print-actions { display: none !important; }
		:global(body) { background: #fff !important; }
		:global(main) { max-width: none !important; padding: 0 !important; }
		/* App shell: min-h-screen + bottom-nav padding would push a blank second sheet. */
		:global(.app-shell) { min-height: 0 !important; padding: 0 !important; }
		/* The on-screen A4 mock height must go, or 297mm + padding overflows onto a second sheet. */
		.invoice { min-height: 0 !important; max-width: none !important; box-shadow: none; padding: 12mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
		/* A long document continues with the same margins, without cutting a row or block in half. */
		.invoice tr, .invoice section, .invoice dl { break-inside: avoid; }
		@page { size: A4; margin: 0; }
	}
</style>
