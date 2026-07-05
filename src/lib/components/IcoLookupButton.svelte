<script lang="ts">
	let message = $state('');
	let loading = $state(false);

	async function lookup(event: MouseEvent) {
		const button = event.currentTarget as HTMLButtonElement;
		const form = button.closest('form');
		const icoInput = form?.elements.namedItem('ico') as HTMLInputElement | null;
		if (!form || !icoInput) return;
		const ico = icoInput.value.replace(/\s/g, '');
		if (!/^\d{8}$/.test(ico)) {
			message = 'IČO musí mať 8 číslic.';
			return;
		}

		loading = true;
		message = 'Hľadám…';
		try {
			const response = await fetch(`/api/ico/${ico}`);
			const result = await response.json();
			if (!response.ok) {
				message = result.message ?? 'Firmu sa nepodarilo nájsť.';
				return;
			}
			for (const key of ['name', 'dic', 'icDph', 'street', 'zip', 'city', 'country']) {
				const input = form.elements.namedItem(key) as HTMLInputElement | null;
				if (input && result[key]) input.value = result[key];
			}
			message = `Doplnené: ${result.name}`;
		} catch {
			message = 'Register je dočasne nedostupný.';
		} finally {
			loading = false;
		}
	}
</script>

<div class="grid gap-1">
	<button type="button" class="btn-secondary" onclick={lookup} disabled={loading}>{loading ? 'Hľadám…' : 'Doplniť podľa IČO'}</button>
	{#if message}<span class="max-w-52 text-xs text-slate-500" aria-live="polite">{message}</span>{/if}
</div>
