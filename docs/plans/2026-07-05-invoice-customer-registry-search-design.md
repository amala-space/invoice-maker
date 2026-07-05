# Invoice Customer Registry Search Design

## Goal

Let an invoice author search both saved customers and the ORSF company registry from `/invoices/new`, select an unsaved company for only that invoice, and optionally save it to the customer address book.

## Interaction

- Replace the saved-customer-only select with an active search picker.
- Show saved customers first and ORSF results in a clearly labelled second group.
- Selecting a saved customer submits its existing customer ID.
- Selecting an ORSF company keeps its full lookup data in the invoice form without creating a customer row.
- Show an explicit “Save to Customers” button for the selected registry company.
- Registry failures do not block saved-customer search or invoice editing.

## Data flow

The active picker calls a server endpoint that returns local matches and ORSF matches. Selecting a registry result performs a full IČO lookup and stores the resulting company fields as hidden invoice-form data. The invoice create action validates those fields and creates an invoice with a direct customer snapshot when no saved customer ID is present. The optional save button creates a normal customer and switches the selection to its ID.

## Persistence

Invoices selected from ORSF do not create hidden or temporary customer rows. The invoice stores the selected company in `customer_snapshot`; `customer_id` becomes nullable for these invoices. A migration updates the foreign-key column accordingly. Saved-customer invoices retain the existing relationship.

## Error handling

- Queries shorter than two characters search saved customers only.
- ORSF timeouts show a non-blocking registry error.
- Invoice submission rejects missing or malformed temporary customer data.
- Saving an already-saved IČO selects the existing customer instead of duplicating it.

## Verification

- Repository tests cover invoices without a saved customer ID and immutable snapshots.
- Service/endpoint tests cover combined search and full registry lookup.
- The production flow is smoke-tested: search ORSF, select without saving, create invoice, and confirm the snapshot while the customer table remains unchanged.
