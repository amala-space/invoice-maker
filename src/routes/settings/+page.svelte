<script lang="ts">
	import IcoLookupButton from '$lib/components/IcoLookupButton.svelte';
	import type { DesktopUpdateStatus } from '../../../desktop/preload-runtime';
	let { data, form } = $props();

	// Only the packaged desktop app exposes this bridge; in a browser there is nothing to update.
	const desktop = $derived(
		typeof window === 'undefined'
			? undefined
			: (window as { desktop?: { checkForUpdates?(): Promise<DesktopUpdateStatus> } }).desktop
	);
	let updateMessage = $state('');
	let checking = $state(false);

	async function checkForUpdates() {
		if (!desktop?.checkForUpdates) return;
		checking = true;
		updateMessage = 'Kontrolujem…';
		try {
			const status = await desktop.checkForUpdates();
			updateMessage =
				status.state === 'available'
					? `K dispozícii je verzia ${status.availableVersion}. Aplikácia ponúkne stiahnutie.`
					: status.state === 'error'
						? 'Kontrolu aktualizácií sa nepodarilo dokončiť.'
						: 'Používate najnovšiu verziu.';
		} catch {
			updateMessage = 'Kontrolu aktualizácií sa nepodarilo dokončiť.';
		} finally {
			checking = false;
		}
	}
</script>

<div class="mb-6"><h1 class="page-title">Nastavenia</h1><p class="muted mt-1">Firemné údaje, platby a predvolené hodnoty faktúr.</p></div>
{#if form?.message}<p class="mb-4 rounded-xl bg-rose-50 p-3 text-rose-700">{form.message}</p>{/if}
{#if form?.success}<p class="mb-4 rounded-xl bg-emerald-50 p-3 text-emerald-700">Nastavenia sú uložené.</p>{/if}
<form method="POST" class="grid items-start gap-6 lg:grid-cols-2">
	<section class="card grid gap-4">
		<h2 class="text-lg font-bold">Dodávateľ</h2>
		<label class="field">Názov firmy<input id="name" name="name" required value={data.company.name} /></label>
		<div class="grid grid-cols-[1fr_auto] items-end gap-2"><label class="field">IČO<input id="ico" name="ico" inputmode="numeric" value={data.company.ico} /></label><IcoLookupButton /></div>
		<div class="grid gap-4 sm:grid-cols-2"><label class="field">DIČ<input name="dic" value={data.company.dic} /></label><label class="field">IČ DPH<input name="icDph" value={data.company.icDph} /></label></div>
		<label class="field">Ulica a číslo<input id="street" name="street" value={data.company.street} /></label>
		<div class="grid grid-cols-2 gap-4"><label class="field">PSČ<input id="zip" name="zip" value={data.company.zip} /></label><label class="field">Mesto<input id="city" name="city" value={data.company.city} /></label></div>
		<label class="field">Krajina<input id="country" name="country" value={data.company.country} /></label>
		<div class="grid gap-4 sm:grid-cols-2"><label class="field">E-mail<input name="email" type="email" value={data.company.email} /></label><label class="field">Telefón<input name="phone" value={data.company.phone} /></label></div>
		<label class="field">Register / zápis<textarea name="register" rows="2">{data.company.register}</textarea></label>
	</section>
	<div class="grid content-start gap-6">
		<section class="card grid gap-4"><h2 class="text-lg font-bold">Platba a DPH</h2>
			<label class="field">IBAN<input name="iban" value={data.company.iban} placeholder="SK31 1200 0000 1987 4263 7541" /></label><label class="field">BIC / SWIFT<input name="bic" value={data.company.bic} /></label>			<label class="field">Režim DPH<select name="vatMode" value={data.company.vatMode}><option value="vat">Platiteľ DPH</option><option value="non_vat">Neplatiteľ DPH</option><option value="reverse_charge">Prenesenie daňovej povinnosti</option></select></label>
		</section>
		<section class="card grid gap-4"><h2 class="text-lg font-bold">Predvolené faktúry</h2>
			<div class="grid gap-4 sm:grid-cols-2"><label class="field">Číslovanie<input name="numberingScheme" value={data.defaults.numberingScheme} /></label><label class="field">Splatnosť (dni)<input name="dueDays" type="number" min="0" value={data.defaults.dueDays} /></label></div>
			<label class="field">Začať číslovanie od<input name="numberingStart" value={data.defaults.numberingStart} placeholder="napr. 2026006 alebo 6" /><span class="text-xs font-normal text-slate-500">Prázdne = od 1. Vyššie už vystavené čísla majú prednosť.</span></label>
			<label class="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" name="showBranding" value="1" checked={data.defaults.showBranding} /><span>Zobraziť logo InvoiceOS na faktúrach</span></label>
			<div class="grid grid-cols-3 gap-4"><label class="field">Mena<input name="currency" value={data.defaults.currency} /></label><label class="field">DPH %<input name="defaultVatRate" type="number" value={data.defaults.defaultVatRate} /></label><label class="field">Jednotka<input name="defaultUnit" value={data.defaults.defaultUnit} /></label></div>
			<label class="field">Poznámka<textarea name="defaultNote" rows="3">{data.defaults.defaultNote}</textarea></label>
		</section>
		<section class="card grid gap-4"><h2 class="text-lg font-bold">Predvolené cenové ponuky</h2>
			<div class="grid gap-4 sm:grid-cols-2"><label class="field">Číslovanie<input name="quoteNumberingScheme" value={data.quoteDefaults.numberingScheme} /></label><label class="field">Platnosť (dni)<input name="quoteValidityDays" type="number" min="0" value={data.quoteDefaults.validityDays} /></label></div>
		</section>
		<section class="card grid gap-3"><h2 class="text-lg font-bold">Aplikácia</h2>
			<p class="text-sm text-slate-600">Verzia <strong>{data.appVersion}</strong></p>
			{#if desktop?.checkForUpdates}
				<button type="button" class="btn-secondary w-full sm:w-auto sm:justify-self-start" onclick={checkForUpdates} disabled={checking}>{checking ? 'Kontrolujem…' : 'Skontrolovať aktualizácie'}</button>
				{#if updateMessage}<p class="text-xs text-slate-500" aria-live="polite">{updateMessage}</p>{/if}
			{:else}
				<p class="muted text-xs">Aktualizácie rieši desktopová aplikácia.</p>
			{/if}
		</section>
		<button class="btn-primary w-full sm:w-auto sm:justify-self-end">Uložiť nastavenia</button>
	</div>
</form>
