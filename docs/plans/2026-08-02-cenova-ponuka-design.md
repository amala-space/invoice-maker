# Cenová ponuka Design

## Goal

Let a Slovak freelancer issue a standalone **cenová ponuka** (quotation), preserve it as a non-binding business record, and convert an accepted quotation into a pre-filled invoice draft.

## Document model

Quotations are first-class documents, rather than invoices with a changed heading. They share customer selection, customer/supplier snapshots, line items, VAT treatment, currency, note, and optional bilingual presentation with invoices.

Each quotation has a separate numbering sequence and lifecycle:

- `draft` — editable and deletable;
- `issued` — printable/PDF-ready offer that can be accepted, rejected, or converted;
- `accepted`, `rejected`, `expired` — terminal quotation outcomes.

An issued quotation does not contribute to invoice numbering, revenue, receivables, overdue counts, or payments.

## User workflow

The new-document page offers a choice between **Faktúra** and **Cenová ponuka**. A quotation uses the familiar customer and item editor, with a quote issue date and validity-until date instead of delivery date and payment due date.

The quotations list and detail pages clearly identify the document type. An issued quotation exposes **Vytvoriť faktúru**, which creates a linked, pre-filled invoice draft. The invoice receives its invoice number only when it is issued. One quotation can produce at most one invoice.

## Print and PDF

The print/PDF document prominently uses the heading **CENOVÁ PONUKA**, its own quotation number, issue date, and validity date. It omits payment instructions, PAY by square QR, variable symbol, delivery date, and payment due date. Invoices retain their present print/PDF layout and payment behavior.

## Safeguards and verification

The application refuses conversion unless the quotation has been issued and has not been converted before. Document-type-specific routes must not allow payments against quotations. Dashboard and invoice reporting queries remain invoice-only.

Automated tests cover separate numbering, the quote lifecycle, conversion eligibility and single-conversion rule, dashboard isolation, and print-data selection/labels. Existing invoice tests continue to prove invoice behavior is unchanged.
