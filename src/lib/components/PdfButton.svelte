<script lang="ts">
	let { href, printHref }: { href: string; printHref: string } = $props();
	let busy = $state(false);

	/** Fetched instead of linked, so the button can show progress until the file is ready. */
	async function download() {
		if (busy) return;
		busy = true;
		try {
			const response = await fetch(href);
			// A failed export redirects to the print page instead of returning a file.
			if (!response.ok || response.headers.get('content-type') !== 'application/pdf') {
				window.location.assign(printHref);
				return;
			}
			const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1];
			const url = URL.createObjectURL(await response.blob());
			const link = document.createElement('a');
			link.href = url;
			link.download = name ?? 'dokument.pdf';
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
		} catch {
			window.location.assign(printHref);
		} finally {
			busy = false;
		}
	}
</script>

<button type="button" class="btn-primary" onclick={download} disabled={busy} aria-live="polite">{busy ? 'Pripravujem PDF…' : 'Stiahnuť PDF'}</button>
