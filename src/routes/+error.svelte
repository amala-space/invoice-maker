<script lang="ts">
	import { page } from '$app/state';
	const message = $derived(
		page.status >= 500 || !page.error?.message || page.error.message === 'Not Found'
			? page.status === 404
				? 'Stránka neexistuje.'
				: 'Operáciu sa nepodarilo dokončiť. Skúste to znova.'
			: page.error.message
	);
</script>

<div class="card mx-auto max-w-lg text-center"><p class="muted">Chyba {page.status}</p><h1 class="page-title mt-1">{message}</h1><a class="btn-primary mt-6" href="/">Späť na prehľad</a></div>
