<script lang="ts">
	import { calcTotals } from '$lib/domain/invoice-calc';
	import CustomerPicker from '$lib/components/CustomerPicker.svelte';
	import type { LineItem, VatMode } from '$lib/domain/types';
	let { data, form } = $props();
	let vatMode = $state<VatMode>('non_vat');
	function newItem(): LineItem { return { description: '', quantity: 1, unit: data.defaults.defaultUnit, unitPriceCents: 0, vatRate: data.defaults.defaultVatRate, discountPct: 0 }; }
	let items = $state<LineItem[]>([newItem()]);
	const totals = $derived(calcTotals(items, vatMode));
	function addItem() { items.push(newItem()); }
	function money(cents: number) { return new Intl.NumberFormat('sk-SK', { style: 'currency', currency: data.defaults.currency }).format(cents / 100); }
</script>
<div class="mb-6 flex items-start justify-between gap-4"><div><a href="/invoices" class="muted hover:text-indigo-700">← Faktúry</a><h1 class="page-title mt-2">Nová faktúra</h1></div><a class="btn-secondary" href="/quotes/new">Vytvoriť cenovú ponuku</a></div>
{#if form?.message}<p class="mb-4 rounded-xl bg-rose-50 p-3 text-rose-700">{form.message}</p>{/if}
<form method="POST" class="grid gap-6 xl:grid-cols-[1fr_22rem]">
<div class="grid gap-6"><section class="card grid gap-4 md:grid-cols-2"><h2 class="text-lg font-bold md:col-span-2">Základné údaje</h2><div class="md:col-span-2"><CustomerPicker /></div><label class="field">Dátum vystavenia<input name="issueDate" type="date" value={data.today} /></label><label class="field">Dátum dodania<input name="deliveryDate" type="date" value={data.today} /></label><label class="field">Splatnosť<input name="dueDate" type="date" value={data.dueDate} /></label><label class="field">Režim DPH<select name="vatMode" bind:value={vatMode}><option value="vat">Platiteľ DPH</option><option value="non_vat">Neplatiteľ DPH</option><option value="reverse_charge">Prenesenie DPH</option></select></label><input type="hidden" name="currency" value={data.defaults.currency} /></section>
<section class="card overflow-x-auto"><div class="mb-4 flex items-center justify-between"><h2 class="text-lg font-bold">Položky</h2><button type="button" class="btn-secondary" onclick={addItem}>+ Položka</button></div>
<div class="grid min-w-[760px] gap-3">{#each items as item, index}<div class="grid grid-cols-[2fr_.6fr_.6fr_1fr_.7fr_.7fr_auto] items-end gap-2"><label class="field">Popis<input name="itemDescription" bind:value={item.description} /></label><label class="field">Množstvo<input name="itemQuantity" type="number" step="0.01" min="0" bind:value={item.quantity} /></label><label class="field">Jedn.<input name="itemUnit" bind:value={item.unit} /></label><label class="field">Cena bez DPH<input name="itemPrice" type="number" step="0.01" min="0" value={item.unitPriceCents / 100} oninput={(e) => item.unitPriceCents = Math.round(Number(e.currentTarget.value) * 100)} /></label><label class="field">DPH %<input name="itemVatRate" type="number" min="0" bind:value={item.vatRate} disabled={vatMode === 'non_vat'} /></label><label class="field">Zľava %<input name="itemDiscount" type="number" min="0" max="100" bind:value={item.discountPct} /></label><button type="button" aria-label="Odstrániť položku" class="btn-danger" onclick={() => items.splice(index, 1)}>×</button></div>{/each}</div></section>
<section class="card"><label class="field">Poznámka<textarea name="note" rows="4">{data.defaults.defaultNote}</textarea></label></section></div>
<aside class="card h-fit xl:sticky xl:top-24"><h2 class="text-lg font-bold">Súhrn</h2><dl class="mt-4 grid gap-3 text-sm"><div class="flex justify-between"><dt>Základ</dt><dd>{money(totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>DPH</dt><dd>{money(totals.vatCents)}</dd></div><div class="flex justify-between border-t border-slate-200 pt-4 text-lg font-bold"><dt>Celkom</dt><dd>{money(totals.totalCents)}</dd></div></dl><div class="mt-6 grid gap-2"><button class="btn-primary" name="intent" value="issue">Vystaviť faktúru</button><button class="btn-secondary" name="intent" value="draft">Uložiť koncept</button></div></aside>
</form>
