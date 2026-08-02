# InvoiceOS

Local-only invoicing app for Slovak freelancers and small businesses. All data lives in a folder on disk — no cloud, no account.

## Features

- Invoice creation with VAT modes: platiteľ DPH, neplatiteľ, prenesenie daňovej povinnosti (reverse charge)
- Numbering schemes (`YYYY####`, `FA-YYYY/###`, …), per-year sequences, variable symbol
- Customer management with IČO lookup from the Slovak business registry (RPO)
- PAY by square QR code on every invoice
- Slovak print/PDF labels by default, optional bilingual SK / EN per invoice
- Server-side PDF generation (Puppeteer/Chromium) + print view fallback
- Payments (partial + full), overdue tracking, dashboard stats
- Issued invoices stay immutable; corrections happen via storno or an opravná faktúra (credit note)

## Data storage

Everything is stored under `DATA_DIR` (default `./data`):

```
data/
  invoiceos.db   # SQLite database (customers, invoices, payments, settings)
  pdfs/          # generated invoice PDFs
```

Point `DATA_DIR` at any folder (e.g. a synced desktop folder) to keep your records there. Back up by copying the folder.

## Development

```bash
pnpm install
pnpm dev
```

## Production (local)

```bash
pnpm build
DATA_DIR=~/Documents/InvoiceOS PORT=4173 ORIGIN=http://127.0.0.1:4173 node build
```

`ORIGIN` must match the URL you open in the browser, otherwise form submissions are rejected (SvelteKit CSRF protection).

## Windows app: installation and updates

Download the latest **InvoiceOS Setup** installer from the [GitHub Releases](https://github.com/amala-space/invoice-maker/releases) page and run it. The Windows installer is per-user, and your invoices remain in your Windows per-user application-data folder rather than the installation directory.

When installed from a release, InvoiceOS checks the public GitHub Releases feed for updates. It asks before downloading an update and again before restarting to install it, so it never replaces the running app without confirmation.

For publishers, create and push a stable `vX.Y.Z` tag in the public `amala-space/invoice-maker` repository. The Windows GitHub Actions workflow is the authoritative check that `better-sqlite3` is rebuilt for Electron and that the NSIS installer packages correctly. Releases are not code-signed yet, so Windows may show its usual unsigned-app warning.

## Tests

```bash
pnpm test        # vitest
pnpm check       # svelte-check
```
