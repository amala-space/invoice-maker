<script lang="ts">
	import PdfButton from '$lib/components/PdfButton.svelte';
	import { formatCents } from '$lib/domain/money';
	import { enhance } from '$app/forms';
	import { createSubmit } from '$lib/submit.svelte';
	import { isOverdue } from '$lib/domain/invoice-status';
	import { formatDate } from '$lib/domain/dates';
	let { data, form } = $props(); const invoice = $derived(data.invoice);
	const remaining = $derived(Math.max(0, invoice.totals.totalCents - invoice.paidCents));
	const overdue = $derived(isOverdue(invoice, data.today));
	const cancelled = $derived(invoice.status === 'cancelled');
	const isCredit = $derived(Boolean(invoice.correctsInvoiceId));
	const submit = createSubmit();
	const takesPayment = $derived(!cancelled && !isCredit && invoice.status !== 'draft' && remaining > 0);
	function money(cents: number) { return formatCents(cents, invoice.currency); }
	/** In-page on purpose: window.confirm() in Electron on Windows can leave every input unfocusable. */
	let deleteDialog = $state<HTMLDialogElement | null>(null);
	function statusLabel() {
		if (cancelled) return 'Stornovaná';
		if (invoice.status === 'paid') return 'Uhradená';
		if (overdue) return 'Po splatnosti';
		return invoice.status === 'draft' ? 'Koncept' : 'Vystavená';
	}
	function statusClass() {
		if (cancelled) return 'bg-slate-200 text-slate-700 line-through';
		if (invoice.status === 'paid') return 'bg-emerald-100 text-emerald-700';
		if (overdue) return 'bg-rose-100 text-rose-700';
		return 'bg-amber-100 text-amber-700';
	}
</script>
<div class="mb-6 flex flex-wrap items-start justify-between gap-4"><div><a href="/invoices" class="muted hover:text-indigo-700">← Faktúry</a><h1 class="page-title mt-2">{invoice.number || 'Koncept faktúry'}</h1><p class="muted mt-1">{invoice.customerSnapshot?.name || `Zákazník ${invoice.customerId}`}</p></div><div class="flex flex-wrap items-center gap-2">{#if isCredit}<span class="rounded-full bg-indigo-100 px-3 py-1.5 text-sm font-bold text-indigo-700">Opravná faktúra</span>{/if}<span class={`rounded-full px-3 py-1.5 text-sm font-bold ${statusClass()}`}>{statusLabel()}</span></div></div>
{#if form?.message}<p class="mb-4 rounded-xl bg-rose-50 p-3 text-rose-700">{form.message}</p>{/if}
{#if cancelled}<p class="mb-4 rounded-xl bg-slate-100 p-3 text-slate-700"><strong>Stornovaná {formatDate(invoice.cancelledAt)}.</strong> Číslo {invoice.number} zostáva rezervované. Dôvod: {invoice.cancelReason}</p>{/if}
{#if data.corrected}<p class="mb-4 rounded-xl bg-indigo-50 p-3 text-indigo-800">Opravná faktúra k <a class="font-bold underline" href={`/invoices/${data.corrected.id}`}>{data.corrected.number}</a> zo dňa {formatDate(data.corrected.issueDate)}.</p>{/if}
{#if data.corrections.length}<p class="mb-4 rounded-xl bg-indigo-50 p-3 text-indigo-800">Opravné faktúry: {#each data.corrections as correction, index}{#if index}, {/if}<a class="font-bold underline" href={`/invoices/${correction.id}`}>{correction.number || 'koncept'}</a> ({money(correction.totals.totalCents)}){/each}</p>{/if}
<div class="grid items-start gap-6 lg:grid-cols-[1fr_22rem]"><div class="grid content-start gap-6"><section class="card"><div class="grid gap-4 sm:grid-cols-3"><div><p class="muted">Vystavenie</p><p class="font-semibold">{formatDate(invoice.issueDate)}</p></div><div><p class="muted">Dodanie</p><p class="font-semibold">{formatDate(invoice.deliveryDate)}</p></div><div><p class="muted">Splatnosť</p><p class="font-semibold">{formatDate(invoice.dueDate)}</p></div></div></section>
<section class="card overflow-x-auto"><table class="w-full min-w-[600px] text-sm"><thead><tr class="border-b border-slate-200 text-left text-slate-500"><th class="pb-3">Položka</th><th class="pb-3 text-right">Množstvo</th><th class="pb-3 text-right">Cena</th><th class="pb-3 text-right">DPH</th></tr></thead><tbody>{#each invoice.items as item}<tr class="border-b border-slate-100"><td class="py-3 font-medium">{item.description}</td><td class="py-3 text-right">{item.quantity} {item.unit}</td><td class="py-3 text-right">{money(item.unitPriceCents)}</td><td class="py-3 text-right">{invoice.vatMode === 'non_vat' ? '—' : `${item.vatRate} %`}</td></tr>{/each}</tbody></table></section>
{#if invoice.note}<section class="card"><h2 class="font-bold">Poznámka</h2><p class="mt-2 whitespace-pre-wrap text-sm text-slate-600">{invoice.note}</p></section>{/if}
{#if data.payments.length}<section class="card"><h2 class="font-bold">Úhrady</h2><ul class="mt-3 divide-y divide-slate-100 text-sm">{#each data.payments as payment (payment.id)}<li class="flex items-center justify-between gap-3 py-2"><span>{formatDate(payment.date)}{payment.note ? ` · ${payment.note}` : ''}</span><span class="flex items-center gap-3"><strong>{money(payment.amountCents)}</strong>{#if !cancelled}<form method="POST" action="?/unpay"><input type="hidden" name="paymentId" value={payment.id} /><button class="font-semibold text-rose-700 hover:underline">Zrušiť úhradu</button></form>{/if}</span></li>{/each}</ul></section>{/if}
{#if takesPayment}<form method="POST" action="?/pay" {@attach enhance(submit.enhance)} class="card grid gap-3"><h2 class="font-bold">Pridať úhradu</h2><div class="grid gap-3 sm:grid-cols-3"><label class="field">Suma<input name="amount" type="number" step="0.01" min="0.01" defaultValue={remaining / 100} /></label><label class="field">Dátum<input name="date" type="date" required defaultValue={data.today} /></label><label class="field">Poznámka<input name="note" /></label></div><button disabled={submit.busy} class="btn-primary w-full sm:w-auto sm:justify-self-end">Zaznamenať úhradu</button></form>{/if}
{#if invoice.status !== 'draft' && !cancelled}<section class="card grid gap-4"><h2 class="font-bold">Oprava dokladu</h2><div class="grid gap-6 sm:grid-cols-2">{#if !isCredit}<form method="POST" action="?/correct" class="grid content-start gap-2"><button class="btn-secondary w-full">Vystaviť opravnú faktúru</button><p class="muted text-xs">Vytvorí koncept s opačnými sumami. Pôvodná faktúra zostáva platná.</p></form>{/if}<form method="POST" action="?/cancel" class="grid content-start gap-2"><button class="btn-danger w-full">Stornovať faktúru</button><label class="field">Dôvod storna<input name="reason" required placeholder="napr. vystavené omylom" /></label><p class="muted text-xs">Storno doklad zneplatní, číslo {invoice.number} sa už nikdy nepoužije.</p></form></div></section>{/if}
{#if invoice.status !== 'draft'}<section class="card grid gap-2"><h2 class="font-bold">Zmazať faktúru</h2><button type="button" class="btn-danger w-full sm:w-auto sm:justify-self-start" onclick={() => deleteDialog?.showModal()}>Zmazať faktúru natrvalo</button><p class="muted text-xs">Doklad aj jeho úhrady nenávratne zmiznú a číslo {invoice.number} sa môže znova použiť. Ak chcete doklad iba zneplatniť a zachovať, použite storno.</p></section>{/if}</div>
<aside class="grid h-fit gap-4"><section class="card"><h2 class="text-lg font-bold">Suma</h2><dl class="mt-4 grid gap-3 text-sm"><div class="flex justify-between"><dt>Základ</dt><dd>{money(invoice.totals.subtotalCents)}</dd></div><div class="flex justify-between"><dt>DPH</dt><dd>{money(invoice.totals.vatCents)}</dd></div><div class="flex justify-between border-t border-slate-200 pt-4 text-lg font-bold"><dt>Celkom</dt><dd>{money(invoice.totals.totalCents)}</dd></div><div class="flex justify-between text-emerald-700"><dt>Uhradené</dt><dd>{money(invoice.paidCents)}</dd></div><div class="flex justify-between font-bold"><dt>Zostáva</dt><dd>{money(remaining)}</dd></div></dl></section>
{#if invoice.status === 'draft'}<div class="card grid gap-2"><a class="btn-secondary" href={`/invoices/${invoice.id}/edit`}>Upraviť koncept</a><a class="btn-secondary" href={`/invoices/${invoice.id}/print`}>Náhľad</a><form method="POST" action="?/issue" class="grid gap-2"><label class="field">Číslo faktúry<input name="number" placeholder={data.nextNumber} /><span class="text-xs font-normal text-slate-500">Prázdne = automaticky {data.nextNumber}.</span></label><button class="btn-primary w-full">Vystaviť</button></form><button type="button" class="btn-danger w-full" onclick={() => deleteDialog?.showModal()}>Zmazať koncept</button></div>{:else}<div class="card grid gap-2"><PdfButton href={`/api/invoices/${invoice.id}/pdf`} printHref={`/invoices/${invoice.id}/print`} /><a class="btn-secondary" href={`/invoices/${invoice.id}/print`}>Tlačiť</a></div>{/if}</aside></div>
<dialog bind:this={deleteDialog} class="m-auto max-w-md rounded-2xl p-6 shadow-xl backdrop:bg-slate-900/40"><p class="font-semibold">Naozaj natrvalo zmazať {invoice.number ? `faktúru ${invoice.number}` : 'koncept faktúry'}?</p><p class="muted mt-1">Táto akcia sa nedá vrátiť.</p><div class="mt-5 flex justify-end gap-2"><button type="button" class="btn-secondary" onclick={() => deleteDialog?.close()}>Zrušiť</button><form method="POST" action="?/delete"><button class="btn-danger">Zmazať</button></form></div></dialog>
