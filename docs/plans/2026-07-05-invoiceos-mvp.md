# InvoiceOS MVP Implementation Plan (Local-Only Edition)

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Local-only invoicing app for Slovak freelancers: create a legally compliant invoice in under 60 seconds, all data stored in a folder on disk.

**Architecture:** SvelteKit (adapter-node) served locally; no cloud, no auth. All state lives in a single user-visible data directory (`DATA_DIR`, default `./data`): a SQLite database plus generated PDFs and uploaded logo. Pure-TypeScript domain engine (money, VAT, numbering) is isolated from I/O and fully unit-tested. PDF output renders the same HTML invoice template used on screen via headless Chromium.

**Tech Stack:** SvelteKit 2 / Svelte 5 (runes), TypeScript, Tailwind CSS 4, better-sqlite3, `bysquare` (PAY by square QR), `qrcode` (QR PNG), Puppeteer (PDF), Vitest.

**Deviation from PRD:** User decision 2026-07-05 overrides PRD tech stack — local-only, folder/database storage, no Firebase, no auth, no cloud sync, no email sending in v1 (mailto + PDF download instead). eFaktúra/Peppol untouched as future work; the "structured data first" principle stays.

---

## Data model (SQLite)

```sql
-- settings: single-row key/value JSON blobs
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); -- 'company', 'invoiceDefaults'

CREATE TABLE customers (
  id TEXT PRIMARY KEY,              -- nanoid
  name TEXT NOT NULL,
  ico TEXT, dic TEXT, ic_dph TEXT,
  street TEXT, city TEXT, zip TEXT, country TEXT NOT NULL DEFAULT 'SK',
  email TEXT, phone TEXT,
  tags TEXT NOT NULL DEFAULT '[]',  -- JSON array
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  number TEXT,                      -- NULL while draft; assigned on issue
  status TEXT NOT NULL DEFAULT 'draft', -- draft|issued|paid (overdue is computed)
  customer_id TEXT NOT NULL REFERENCES customers(id),
  customer_snapshot TEXT NOT NULL,  -- JSON copy at issue time
  supplier_snapshot TEXT NOT NULL,  -- JSON copy of company settings at issue time
  currency TEXT NOT NULL DEFAULT 'EUR',
  issue_date TEXT, due_date TEXT, delivery_date TEXT,
  vat_mode TEXT NOT NULL DEFAULT 'vat',  -- vat|non_vat|reverse_charge
  items TEXT NOT NULL DEFAULT '[]',      -- JSON array of line items (qty, unit, unitPriceCents, vatRate, discountPct)
  note TEXT, variable_symbol TEXT,
  totals TEXT NOT NULL DEFAULT '{}',     -- JSON computed totals (persisted for immutability once issued)
  paid_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  amount_cents INTEGER NOT NULL,
  date TEXT NOT NULL, note TEXT
);
```

Money = integer cents everywhere. Dates = ISO `YYYY-MM-DD` strings.

## Directory layout

```
src/lib/domain/        pure TS, no I/O: money.ts, invoice-calc.ts, numbering.ts, types.ts
src/lib/server/        db.ts (sqlite open + migrations), repos/*.ts, pdf.ts, paybysquare.ts, ico-lookup.ts
src/routes/            +layout.svelte (app shell, mobile-first nav)
  /                    dashboard
  /invoices            list  /invoices/new  /invoices/[id]  /invoices/[id]/print
  /customers           list + create/edit
  /settings            company profile, numbering, defaults
  /api/ico/[ico]       GET → registry lookup proxy
  /api/invoices/[id]/pdf  GET → generated PDF
```

---

### Task 1: Scaffold

- `git init`; scaffold SvelteKit (TS) with `pnpm dlx sv create --template minimal --types ts`; add Tailwind 4 (`@tailwindcss/vite`), Vitest, adapter-node.
- Deps: `better-sqlite3`, `bysquare`, `qrcode`, `nanoid`, `puppeteer`; dev: `@types/better-sqlite3`, `@types/qrcode`.
- `app.css` imported in root `+layout.svelte` (loaded at first paint — lesson `dev-only-dynamic-css-import-reflow`).
- Commit: `chore: scaffold SvelteKit + Tailwind + SQLite deps`.

### Task 2: Domain engine (TDD)

**Files:** `src/lib/domain/{types,money,invoice-calc,numbering}.ts`, tests in `src/lib/domain/*.test.ts`.

- `money.ts`: `formatCents(cents, currency, locale)`, `roundHalfUp(n)`.
- `invoice-calc.ts`: line total = qty × unitPriceCents × (1 − discountPct/100), rounded half-up per line; VAT per line by rate; totals grouped by VAT rate (Slovak požiadavka: rekapitulácia DPH); modes: `vat` (adds VAT), `non_vat` (no VAT, note "Nie je platiteľ DPH"), `reverse_charge` (0 VAT, note "Prenesenie daňovej povinnosti").
- `numbering.ts`: scheme string like `YYYY####` → next number given year + last sequence; also `variableSymbol` derived (digits only).
- Tests first, watch fail, implement, pass, commit per module.

### Task 3: SQLite layer

**Files:** `src/lib/server/db.ts`, `src/lib/server/repos/{settings,customers,invoices}.ts`.

- `db.ts`: open `${DATA_DIR}/invoiceos.db` (env `DATA_DIR`, default `./data`, mkdir -p), WAL mode, run idempotent migrations (schema above, `user_version` pragma).
- Repos: typed CRUD; invoice repo enforces: issue = assign number (numbering scheme + max existing), snapshot supplier/customer, freeze totals; payments update `paid_cents`; status transitions draft→issued→paid.
- Vitest with `DATA_DIR` pointing at temp dir.

### Task 4: Services

- `paybysquare.ts`: wrap `bysquare` → encode IBAN, amount, VS, note → string; `qrcode` → data-URI PNG.
- `ico-lookup.ts`: GET `https://api.statistics.sk/rpo/v1/entity/{ico}` (RPO open data), map to name/address/legal form; timeouts + graceful failure (form stays manual).
- Route `/api/ico/[ico]/+server.ts` proxies it (keeps fetch server-side).

### Task 5: UI

- App shell: mobile-first bottom nav (Dashboard, Faktúry, Zákazníci, Nastavenia), top bar with "Nová faktúra" CTA.
- Settings: company form (IČO lookup button), bank account (IBAN), numbering scheme, VAT mode default, default due days, default note, logo upload (stored in `DATA_DIR/logo.*`).
- Customers: list/search, create/edit form with IČO lookup, archive toggle, tags.
- Invoice form: customer picker (or inline-create), line items (desc, qty, unit, unit price, VAT rate, discount), live totals from domain engine, dates (issue defaults today, due = today + default days), note, draft save + issue action.
- Invoice list: status chips (Draft/Issued/Paid/Overdue computed), filter, totals.
- Invoice detail: totals, payments (add payment, mark fully paid), PDF/print buttons, copy PAY by square payload.
- Server `load`/form actions everywhere (progressive enhancement `use:enhance`).

### Task 6: Invoice document + PDF

- `/invoices/[id]/print`: print-optimized bilingual (SK primary, EN secondary labels) invoice document — supplier/customer blocks, items table, VAT recap, PAY by square QR + payment box, notes, "Nie je platiteľ DPH"/reverse-charge clauses.
- `src/lib/server/pdf.ts`: Puppeteer renders that route → A4 PDF → save `DATA_DIR/pdfs/<number>.pdf` + stream via `/api/invoices/[id]/pdf`.
- Fallback: if Chromium unavailable, button degrades to browser print dialog on the print route.

### Task 7: Dashboard

- Unpaid total, overdue total + count, revenue this month/year, recent invoices, top customers. All SQL aggregates in `load`.

### Task 8: Verify

- `pnpm vitest run`, `pnpm check` (svelte-check), `pnpm build`, boot `node build` with temp `DATA_DIR`, drive flow: settings → customer → invoice → issue → PDF exists in folder → mark paid → dashboard reflects.

## Out of scope v1 (tracked, not built)

Recurring invoices, reminders, share links, email sending, multi-template gallery (one clean template ships), CSV/Excel export, expenses/quotes/CRM/eFaktúra modules, PWA/offline (already local).
