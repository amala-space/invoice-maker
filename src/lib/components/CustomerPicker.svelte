<script lang="ts">
	import type { Customer, CustomerDetails } from '$lib/domain/types';

	type LocalResult = { source: 'local'; id: string; name: string; ico: string; city: string };
	type RegistryResult = { source: 'registry'; ico: string; name: string; city: string; legalForm: string; status: string };
	type Selected =
		| { source: 'local'; id: string; name: string; ico: string; city: string }
		| { source: 'registry'; name: string; ico: string; city: string; snapshot: CustomerDetails };

	/** Pre-selects the customer of an existing draft: a saved one, or an invoice-only snapshot. */
	let { customer = null }: { customer?: Customer | CustomerDetails | null } = $props();

	function initialSelection(): Selected | null {
		if (!customer) return null;
		const { name, ico, city } = customer;
		return 'id' in customer
			? { source: 'local', id: customer.id, name, ico, city }
			: { source: 'registry', name, ico, city, snapshot: customer };
	}

	let selected = $state<Selected | null>(initialSelection());
	let query = $state(initialSelection()?.name ?? '');
	let local = $state<LocalResult[]>([]);
	let registry = $state<RegistryResult[]>([]);
	let loading = $state(false);
	let saving = $state(false);
	let message = $state('');
	/** The panel floats over the fields below, so it must close on Escape or an outside click. */
	let open = $state(false);
	let container = $state<HTMLDivElement | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let requestNumber = 0;

	function closeOnOutsidePointer(event: PointerEvent) {
		if (open && container && !container.contains(event.target as Node)) open = false;
	}

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) open = false;
	}

	/** Blocks submitting without a customer in the browser, so the rest of the form is not lost. */
	$effect(() => {
		input?.setCustomValidity(selected ? '' : 'Vyberte zákazníka zo zoznamu.');
	});

	$effect(() => {
		const value = query.trim();
		// Any answer still on its way belongs to an older query.
		requestNumber++;
		loading = false;
		if (selected || value.length < 2) {
			local = [];
			registry = [];
			return;
		}
		loading = true;
		const timer = setTimeout(() => void runSearch(value), 250);
		return () => clearTimeout(timer);
	});

	async function runSearch(value: string) {
		const current = ++requestNumber;
		loading = true;
		message = '';
		try {
			const response = await fetch(`/api/customers/search?q=${encodeURIComponent(value)}`);
			const result = await response.json();
			if (current !== requestNumber) return;
			local = result.local ?? [];
			registry = result.registry ?? [];
			message = result.registryError ?? '';
		} catch {
			if (current === requestNumber) message = 'Vyhľadávanie je momentálne nedostupné.';
		} finally {
			if (current === requestNumber) loading = false;
		}
	}

	function selectLocal(customer: LocalResult) {
		selected = { ...customer };
		query = customer.name;
		open = false;
	}

	async function selectRegistry(company: RegistryResult) {
		const current = ++requestNumber;
		loading = true;
		message = '';
		try {
			const response = await fetch(`/api/ico/${company.ico}`);
			const details = await response.json();
			if (current !== requestNumber) return;
			if (!response.ok) throw new Error(details.message);
			selected = {
				source: 'registry', name: details.name, ico: details.ico, city: details.city,
				snapshot: {
					name: details.name, ico: details.ico, dic: details.dic ?? '', icDph: details.icDph ?? '',
					street: details.street ?? '', city: details.city ?? '', zip: details.zip ?? '',
					country: details.country || 'SK', email: '', phone: '', tags: []
				}
			};
			query = details.name;
			open = false;
		} catch (error) {
			if (current === requestNumber) message = error instanceof Error ? error.message : 'Firmu sa nepodarilo načítať.';
		} finally {
			if (current === requestNumber) loading = false;
		}
	}

	async function saveSelected() {
		if (!selected || selected.source !== 'registry') return;
		saving = true;
		message = '';
		try {
			const response = await fetch('/api/customers', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ico: selected.ico })
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.message);
			selected = {
				source: 'local', id: result.customer.id, name: result.customer.name,
				ico: result.customer.ico, city: result.customer.city
			};
			message = 'Zákazník bol uložený.';
		} catch (error) {
			message = error instanceof Error ? error.message : 'Zákazníka sa nepodarilo uložiť.';
		} finally {
			saving = false;
		}
	}

	function clearSelection() {
		selected = null;
		query = '';
		message = '';
		open = false;
		input?.focus();
	}

	/** Typing over a chosen customer starts a new search; the field is never locked. */
	function handleInput() {
		selected = null;
		message = '';
		open = true;
	}
</script>

<svelte:window onpointerdown={closeOnOutsidePointer} onkeydown={closeOnEscape} />

<div class="relative grid gap-2" bind:this={container}>
	<label class="field">Zákazník
		<input
			bind:this={input}
			class="scroll-mt-28"
			bind:value={query}
			placeholder="Hľadať názov alebo IČO…"
			autocomplete="off"
			disabled={saving}
			oninput={handleInput}
			onfocus={() => { open = true; if (selected) input?.select(); }}
		/>
	</label>
	<input type="hidden" name="customerId" value={selected?.source === 'local' ? selected.id : ''} />
	<input type="hidden" name="customerSnapshot" value={selected?.source === 'registry' ? JSON.stringify(selected.snapshot) : ''} />

	{#if selected}
		<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
			<div><p class="font-semibold text-indigo-950">{selected.name}</p><p class="text-xs text-indigo-700">IČO {selected.ico}{selected.city ? ` · ${selected.city}` : ''}</p></div>
			<div class="flex flex-wrap gap-2">
				{#if selected.source === 'registry'}<button type="button" class="btn-secondary" onclick={saveSelected} disabled={saving}>{saving ? 'Ukladám…' : 'Uložiť medzi zákazníkov'}</button>{/if}
				<button type="button" class="btn-secondary" onclick={clearSelection}>Zmeniť</button>
			</div>
		</div>
	{:else if open && query.trim().length >= 2}
		<div class="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
			{#if loading}<p class="p-3 text-sm text-slate-500">Hľadám…</p>{/if}
			{#if local.length}<p class="px-3 py-2 text-xs font-bold uppercase text-slate-400">Uložení zákazníci</p>{/if}
			{#each local as customer}<button type="button" class="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50" onclick={() => selectLocal(customer)}><span class="block font-semibold">{customer.name}</span><span class="text-xs text-slate-500">IČO {customer.ico}{customer.city ? ` · ${customer.city}` : ''}</span></button>{/each}
			{#if registry.length}<p class="mt-1 border-t border-slate-100 px-3 py-2 text-xs font-bold uppercase text-slate-400">Register ORSF</p>{/if}
			{#each registry as company}<button type="button" class="block w-full rounded-lg px-3 py-2 text-left hover:bg-indigo-50" onclick={() => selectRegistry(company)}><span class="block font-semibold">{company.name}</span><span class="text-xs text-slate-500">IČO {company.ico}{company.city ? ` · ${company.city}` : ''}</span></button>{/each}
			{#if !loading && !local.length && !registry.length}<p class="p-3 text-sm text-slate-500">Nič sa nenašlo.</p>{/if}
		</div>
	{/if}
	{#if message}<p class="text-xs text-slate-500" aria-live="polite">{message}</p>{/if}
</div>
