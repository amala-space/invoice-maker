<script lang="ts">
	import { enhance } from '$app/forms';
	import { createSubmit } from '$lib/submit.svelte';
	import CustomerPicker from '$lib/components/CustomerPicker.svelte';
	import type { LineItem } from '$lib/domain/types';
	let { data, form } = $props();
	function initialItems() { return data.quote.items.map((item: LineItem) => ({ ...item })); }
	let items = $state(initialItems());
	function initialVatMode() { return data.quote.vatMode; }
	let vatMode = $state(initialVatMode());
	const submit = createSubmit();
</script>

<div class="mb-6"><a href={`/quotes/${data.quote.id}`} class="muted">← Cenová ponuka</a><h1 class="page-title mt-2">Upraviť koncept</h1></div>
{#if form?.message}<p class="mb-4 rounded-xl bg-rose-50 p-3 text-rose-700">{form.message}</p>{/if}
<form method="POST" {@attach enhance(submit.enhance)} class="grid gap-6"><section class="card grid gap-4 md:grid-cols-2"><div class="md:col-span-2"><CustomerPicker customer={data.customer} /></div><label class="field">Vystavenie<input name="issueDate" type="date" defaultValue={data.quote.issueDate} /></label><label class="field">Platná do<input name="validUntil" type="date" defaultValue={data.quote.validUntil} /></label><label class="field">DPH<select name="vatMode" bind:value={vatMode}><option value="vat">Platiteľ DPH</option><option value="non_vat">Neplatiteľ DPH</option><option value="reverse_charge">Prenesenie DPH</option></select></label><input type="hidden" name="currency" value={data.quote.currency} /></section><section class="card overflow-x-auto"><div class="grid min-w-[720px] gap-3">{#each items as item, index}<div class="grid grid-cols-[2fr_.6fr_.6fr_1fr_.7fr_.7fr_auto] items-end gap-2"><label class="field">Popis<input name="itemDescription" required bind:value={item.description} /></label><label class="field">Počet<input name="itemQuantity" type="number" step="any" min="0" bind:value={item.quantity} /></label><label class="field">Jedn.<input name="itemUnit" bind:value={item.unit} /></label><label class="field">Cena<input name="itemPrice" type="number" step=".01" value={item.unitPriceCents / 100} oninput={(event) => item.unitPriceCents = Math.round(Number(event.currentTarget.value) * 100)} /></label><label class="field">DPH %<input name="itemVatRate" type="number" bind:value={item.vatRate} /></label><label class="field">Zľava %<input name="itemDiscount" type="number" bind:value={item.discountPct} /></label><button type="button" class="btn-danger" onclick={() => items.splice(index, 1)}>×</button></div>{/each}</div><button type="button" class="btn-secondary mt-4" onclick={() => items.push({ description: '', quantity: 1, unit: data.defaults.defaultUnit, unitPriceCents: 0, vatRate: data.defaults.defaultVatRate, discountPct: 0 })}>+ Položka</button></section><section class="card"><label class="field">Poznámka<textarea name="note" rows="3">{data.quote.note}</textarea></label></section><div class="flex gap-2"><button class="btn-primary" disabled={submit.busy}>Uložiť zmeny</button><a class="btn-secondary" href={`/quotes/${data.quote.id}`}>Zrušiť</a></div></form>
