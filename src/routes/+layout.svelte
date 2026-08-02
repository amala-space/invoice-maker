<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';

	let { children } = $props();
	const links = [
		{ href: '/', label: 'Prehľad', icon: '⌂' },
		{ href: '/invoices', label: 'Faktúry', icon: '▤' },
		{ href: '/quotes', label: 'Ponuky', icon: '✦' },
		{ href: '/customers', label: 'Zákazníci', icon: '♙' },
		{ href: '/settings', label: 'Nastavenia', icon: '⚙' }
	];
	const active = (href: string) => href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>InvoiceOS</title>
</svelte:head>

<div class="min-h-screen pb-24 lg:pb-8">
	<header class="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
		<div class="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
			<a href="/" class="text-xl font-black tracking-tight text-indigo-700">InvoiceOS</a>
			<nav class="hidden items-center gap-1 lg:flex" aria-label="Hlavná navigácia">
				{#each links as link}
					<a href={link.href} class={`rounded-lg px-3 py-2 text-sm font-semibold ${active(link.href) ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>{link.label}</a>
				{/each}
			</nav>
			<a class="btn-primary" href="/invoices/new">+ Nový doklad</a>
		</div>
	</header>
	<main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{@render children()}</main>
</div>

<nav class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white px-2 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Mobilná navigácia">
	{#each links as link}
		<a href={link.href} class={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${active(link.href) ? 'text-indigo-700' : 'text-slate-500'}`}>
			<span class="text-lg" aria-hidden="true">{link.icon}</span>{link.label}
		</a>
	{/each}
</nav>
