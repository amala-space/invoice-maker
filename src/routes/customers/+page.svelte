<script lang="ts">import IcoLookupButton from '$lib/components/IcoLookupButton.svelte'; let { data, form } = $props(); let open = $state(false);</script>
<div class="mb-6 flex items-start justify-between gap-4"><div><h1 class="page-title">Zákazníci</h1><p class="muted mt-1">Adresár odberateľov pre rýchle vystavenie faktúry.</p></div><button class="btn-primary" onclick={() => open = !open}>+ Pridať</button></div>
{#if form?.message}<p class={`mb-4 rounded-xl p-3 ${form.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{form.message}</p>{/if}
{#if open}
<form method="POST" action="?/create" class="card mb-6 grid gap-4 md:grid-cols-2">
	<h2 class="text-lg font-bold md:col-span-2">Nový zákazník</h2><label class="field">Názov<input name="name" required /></label><div class="grid grid-cols-[1fr_auto] items-end gap-2"><label class="field">IČO<input name="ico" inputmode="numeric" /></label><IcoLookupButton /></div>
	<label class="field">DIČ<input name="dic" /></label><label class="field">IČ DPH<input name="icDph" /></label><label class="field md:col-span-2">Ulica<input name="street" /></label>
	<label class="field">PSČ<input name="zip" /></label><label class="field">Mesto<input name="city" /></label><label class="field">Krajina<input name="country" value="SK" /></label><label class="field">E-mail<input name="email" type="email" /></label><label class="field">Telefón<input name="phone" /></label><label class="field">Tagy (čiarkou)<input name="tags" /></label>
	<button class="btn-primary md:col-span-2">Uložiť zákazníka</button>
</form>{/if}
<form method="GET" action="/customers" class="mb-4 flex flex-wrap gap-2"><input class="min-h-11 flex-1 rounded-xl border border-slate-300 px-3" name="q" defaultValue={data.query} placeholder="Hľadať uloženého zákazníka alebo firmu v registri…" /><label class="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm"><input type="checkbox" name="archived" defaultChecked={data.showArchived} /> Aj archivovaní</label><button class="btn-secondary">Hľadať</button></form>
{#if data.registryError}<p class="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">{data.registryError} Lokálne výsledky zostávajú dostupné.</p>{/if}
{#if data.query && data.registryResults.length}
	<section class="mb-6"><h2 class="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Výsledky z registra ORSF</h2><div class="grid gap-3">
	{#each data.registryResults as company}<article class="card flex flex-wrap items-center justify-between gap-4"><div><p class="font-bold">{company.name}</p><p class="muted">IČO {company.ico}{company.city ? ` · ${company.city}` : ''}{company.status ? ` · ${company.status}` : ''}</p></div><form method="POST" action="?/import"><input type="hidden" name="ico" value={company.ico} /><button class="btn-primary">Pridať zákazníka</button></form></article>{/each}
	</div></section>
{/if}
{#if data.query}<h2 class="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Uložení zákazníci</h2>{/if}
<div class="grid gap-3">
{#each data.customers as customer}
	<article class="card flex flex-wrap items-center justify-between gap-4"><div><a class="font-bold hover:text-indigo-700" href={`/customers/${customer.id}`}>{customer.name}</a><p class="muted">{customer.ico ? `IČO ${customer.ico} · ` : ''}{customer.city || 'Bez adresy'}</p></div><div class="flex gap-2"><a class="btn-secondary" href={`/customers/${customer.id}`}>Upraviť</a><form method="POST" action="?/archive"><input type="hidden" name="id" value={customer.id} /><input type="hidden" name="archived" value={String(!customer.archived)} /><button class="btn-secondary">{customer.archived ? 'Obnoviť' : 'Archivovať'}</button></form></div></article>
{:else}<div class="card text-center text-slate-500">{data.query ? 'Medzi uloženými zákazníkmi sa nič nenašlo.' : 'Zatiaľ tu nie je žiadny zákazník.'}</div>{/each}
</div>
