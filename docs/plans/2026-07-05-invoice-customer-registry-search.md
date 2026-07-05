# Invoice Customer Registry Search Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add active saved-customer and ORSF search to `/invoices/new`, allowing registry companies to be used without saving and optionally added to Customers.

**Architecture:** A reusable server-backed picker returns local and registry matches. Saved selections submit `customerId`; registry selections submit validated customer snapshot JSON. SQLite permits a null customer relationship while preserving the immutable snapshot required for the invoice document.

**Tech Stack:** SvelteKit 2, Svelte 5 runes, TypeScript, SQLite/better-sqlite3, Vitest, ORSF REST API.

---

### Task 1: Support unsaved customer snapshots in the domain and repository

**Files:**
- Modify: `src/lib/domain/types.ts`
- Modify: `src/lib/server/db.ts`
- Modify: `src/lib/server/repos/invoices.ts`
- Modify: `src/lib/server/repos/repos.test.ts`

**Step 1: Write the failing repository test**

Add a test that calls `createInvoice` with `customerId: null` and a complete `customerSnapshot`, then asserts the persisted invoice has no customer ID and retains the snapshot. Assert issuing the invoice preserves that supplied snapshot rather than looking up a customer.

**Step 2: Run the focused test and verify RED**

Run: `rtk pnpm vitest run src/lib/server/repos/repos.test.ts`

Expected: FAIL because `customerId` is required and issuing requires a customer row.

**Step 3: Add the snapshot type and migration**

- Define `CustomerDetails` as the invoice-relevant fields without repository metadata.
- Change `Invoice.customerId` to `string | null` and `Invoice.customerSnapshot` to `CustomerDetails | null`.
- Add migration 2 that rebuilds `invoices` with nullable `customer_id`, preserving rows, indexes, and payment foreign keys.

**Step 4: Update repository creation and issuing**

- Change `InvoiceInput` to accept `customerId: string | null` and optional `customerSnapshot`.
- Require exactly one usable source: saved ID or supplied snapshot.
- Persist the supplied snapshot for registry-only drafts.
- During issue, use the saved customer when an ID exists; otherwise retain the supplied snapshot.

**Step 5: Run tests and commit**

Run: `rtk pnpm vitest run src/lib/server/repos/repos.test.ts`

Expected: PASS.

Commit: `feat: support invoice-only customer snapshots`

### Task 2: Add combined customer search and optional-save endpoints

**Files:**
- Create: `src/routes/api/customers/search/+server.ts`
- Create: `src/routes/api/customers/+server.ts`
- Modify: `src/lib/server/services.test.ts`
- Test: `src/routes/api/customers/customers-api.test.ts`

**Step 1: Write failing endpoint tests**

Test that:

- `GET /api/customers/search?q=acme` returns local results and ORSF results with a `source` discriminator.
- ORSF failure still returns local results and a registry warning.
- `POST /api/customers` saves a full lookup result, returns its ID, and reuses an existing IČO instead of duplicating it.

**Step 2: Run the endpoint tests and verify RED**

Run: `rtk pnpm vitest run src/routes/api/customers/customers-api.test.ts`

Expected: FAIL because the handlers do not exist.

**Step 3: Implement minimal handlers**

- Search local customer fields and call `searchCompanies` for queries of at least two characters.
- Return `{ local, registry, registryError }`.
- Validate an eight-digit IČO on save, call `lookupIco`, create the customer, and return `{ customer }`.
- Return an existing customer for duplicate IČO.

**Step 4: Run tests and commit**

Run: `rtk pnpm vitest run src/routes/api/customers/customers-api.test.ts src/lib/server/services.test.ts`

Expected: PASS.

Commit: `feat: add invoice customer search API`

### Task 3: Build and integrate the active customer picker

**Files:**
- Create: `src/lib/components/CustomerPicker.svelte`
- Modify: `src/routes/invoices/new/+page.svelte`
- Modify: `src/routes/invoices/new/+page.server.ts`

**Step 1: Implement picker state and rendering**

- Debounce input by approximately 250 ms.
- Query `/api/customers/search?q=...` after two characters.
- Render saved customers first and ORSF companies second.
- Show loading, empty, and non-blocking registry-error states.
- Use accessible buttons/options and keyboard-focusable results.

**Step 2: Implement selection behavior**

- Saved selection sets hidden `customerId` and clears snapshot JSON.
- Registry selection calls `/api/ico/{ico}`, stores full customer details in hidden JSON, and leaves `customerId` empty.
- Display the selected company and a clear/change control.
- Display “Uložiť medzi zákazníkov” only for registry selections; POST to `/api/customers`, then switch to the returned saved ID without resetting invoice fields.

**Step 3: Validate invoice submission**

- Parse `customerSnapshot` JSON server-side.
- Permit either a saved customer ID or a validated snapshot.
- Reject missing names, malformed IČO values, or incomplete selections with `fail(400)`.
- Pass the selected source to `createInvoice`.

**Step 4: Run checks and commit**

Run: `rtk pnpm check && rtk pnpm test`

Expected: zero diagnostics and all tests passing.

Commit: `feat: add active customer picker to invoice creation`

### Task 4: End-to-end verification

**Files:**
- Modify only if verification exposes a defect.

**Step 1: Run the complete gate**

Run: `rtk pnpm test && rtk pnpm check && rtk pnpm build && rtk git diff --check`

Expected: all commands exit 0.

**Step 2: Smoke-test registry-only selection**

- Start the production build with a temporary `DATA_DIR`.
- Search `slovnaft` from `/invoices/new`.
- Select SLOVNAFT without saving it.
- Create a draft invoice.
- Verify the invoice snapshot contains SLOVNAFT and the customer table remains empty.

**Step 3: Smoke-test optional save**

- Repeat the search.
- Click “Uložiť medzi zákazníkov”.
- Verify the picker stays selected and one customer row is created.

**Step 4: Commit any verification fixes**

Commit only if changes were required: `fix: complete invoice registry customer flow`
