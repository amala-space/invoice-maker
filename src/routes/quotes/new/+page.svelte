<script lang="ts">
	import { formatCents } from '$lib/domain/money';
	import { enhance } from '$app/forms';
	import { createSubmit } from '$lib/submit.svelte';
	import { calcTotals } from '$lib/domain/invoice-calc';
	import CustomerPicker from '$lib/components/CustomerPicker.svelte';
	import type { LineItem, VatMode } from '$lib/domain/types';
	let { data, form } = $props();
	function initialVatMode(): VatMode { return data.vatMode; }
	let vatMode = $state<VatMode>(initialVatMode());
	const submit = createSubmit();
	function newItem(): LineItem { return { description: '', quantity: 1, unit: data.invoiceDefaults.defaultUnit, unitPriceCents: 0, vatRate: data.invoiceDefaults.defaultVatRate, discountPct: 0 }; }
	let items = $state<LineItem[]>([newItem()]);
	const totals = $derived(calcTotals(items, vatMode));
	function addItem() { items.push(newItem()); }
	function money(cents: number) { return formatCents(cents, data.invoiceDefaults.currency); }
</script>

<div class="mb-6 flex items-start justify-between gap-4"><div><a href="/quotes" class="muted hover:text-indigo-700">← Cenové ponuky</a><h1 class="page-title mt-2">Nová cenová ponuka</h1></div><a class="btn-secondary" href="/invoices/new">Vytvoriť faktúru</a></div>
{#if form?.message}<p class="mb-4 rounded-xl bg-rose-50 p-3 text-rose-700">{form.message}</p>{/if}
<form method="POST" {@attach enhance(submit.enhance)} class="grid items-start gap-6 xl:grid-cols-[1fr_22rem]"><div class="grid content-start gap-6"><section class="card grid gap-4 md:grid-cols-2"><h2 class="text-lg font-bold md:col-span-2">Základné údaje</h2><div class="md:col-span-2"><CustomerPicker /></div><label class="field">Dátum vystavenia<input name="issueDate" type="date" defaultValue={data.today} /></label><label class="field">Platná do<input name="validUntil" type="date" defaultValue={data.validUntil} /></label><label class="field">Režim DPH<select name="vatMode" bind:value={vatMode}><option value="vat">Platiteľ DPH</option><option value="non_vat">Neplatiteľ DPH</option><option value="reverse_charge">Prenesenie DPH</option></select></label><input type="hidden" name="currency" value={data.invoiceDefaults.currency} /></section>
<section class="card"><div class="mb-4 flex items-center justify-between"><h2 class="text-lg font-bold">Položky</h2><button type="button" class="btn-secondary" onclick={addItem}>+ Položka</button></div><div class="grid gap-3">{#each items as item, index}<div class="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(9rem,2fr)_.7fr_.7fr_1fr_.7fr_.7fr_auto] lg:items-end lg:rounded-none lg:border-0 lg:p-0"><label class="field min-w-0 sm:col-span-2 lg:col-span-1">Popis<input name="itemDescription" required bind:value={item.description} /></label><label class="field min-w-0">Množstvo<input name="itemQuantity" type="number" step="any" min="0" bind:value={item.quantity} /></label><label class="field min-w-0">Jedn.<input name="itemUnit" bind:value={item.unit} /></label><label class="field min-w-0">Cena bez DPH<input name="itemPrice" type="number" step="0.01" min="0" value={item.unitPriceCents / 100} oninput={(event) => item.unitPriceCents = Math.round(Number(event.currentTarget.value) * 100)} /></label><label class="field min-w-0">DPH %<input name="itemVatRate" type="number" min="0" bind:value={item.vatRate} readonly={vatMode === 'non_vat'} /></label><label class="field min-w-0">Zľava %<input name="itemDiscount" type="number" min="0" max="100" bind:value={item.discountPct} /></label><button type="button" aria-label="Odstrániť položku" class="btn-danger justify-self-start sm:col-span-2 lg:col-span-1 lg:justify-self-auto lg:px-3" onclick={() => items.splice(index, 1)}>×</button></div>{/each}</div></section>
<section class="card"><label class="field">Poznámka<textarea name="note" rows="4">{data.invoiceDefaults.defaultNote}</textarea></label></section></div>
<aside class="card h-fit xl:sticky xl:top-24"><h2 class="text-lg font-bold">Súhrn</h2><dl class="mt-4 grid gap-3 text-sm"><div class="flex justify-between"><dt>Základ</dt><dd>{money(totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>DPH</dt><dd>{money(totals.vatCents)}</dd></div><div class="flex justify-between border-t border-slate-200 pt-4 text-lg font-bold"><dt>Celkom</dt><dd>{money(totals.totalCents)}</dd></div></dl><div class="mt-6 grid gap-2"><button class="btn-primary" disabled={submit.busy} name="intent" value="issue">Vystaviť cenovú ponuku</button><button class="btn-secondary" disabled={submit.busy} name="intent" value="draft">Uložiť koncept</button></div></aside></form>
