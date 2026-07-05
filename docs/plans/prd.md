# Product Requirements Document (PRD)

## Product Name

**Working title:** InvoiceOS (placeholder)

---

# Vision

Create the simplest invoicing and business administration platform for Slovak freelancers and small businesses.

The product should allow users to issue a legally compliant invoice in under one minute while remaining future-proof for Slovakia's upcoming eFaktúra requirements.

The application is not intended to become accounting software. Instead, it acts as the operational hub for running a small business.

---

# Problem Statement

Current invoicing software suffers from one or more of the following:

* complex onboarding
* dated interfaces
* unnecessary accounting functionality
* poor mobile experience
* difficult customization
* limited automation
* vendor lock-in
* weak API support
* insufficient preparation for upcoming e-invoicing

Freelancers often only need:

* issue invoices
* receive payments
* keep records
* export data for accountants

Everything else becomes friction.

---

# Goals

### Primary

Allow users to create and send an invoice within 60 seconds.

### Secondary

Become the operational dashboard for freelancers.

### Long-term

Support Slovak eFaktúra and Peppol without changing the user workflow.

---

# Target Users

### Primary

* Slovak živnostníci
* consultants
* software developers
* designers
* photographers
* researchers
* independent professionals

### Secondary

* micro companies (1-10 employees)
* agencies
* NGOs

---

# MVP Features

## Company Profile

* company details
* IČO lookup
* DIČ / IČ DPH
* bank accounts
* logo
* invoice templates
* payment terms
* signature (optional)

---

## Customer Management

* company lookup by IČO
* international customers
* contacts
* billing addresses
* tags
* archived customers

---

## Invoice Creation

* products/services
* quantities
* VAT
* discounts
* notes
* due date
* issue date
* recurring invoices
* draft mode

---

## PDF Generation

* beautiful templates
* bilingual support
* QR payment
* PAY by square
* branding
* print friendly

---

## Sending

* email directly
* download PDF
* share link
* copy payment link

---

## Payments

* mark paid
* partial payments
* overdue status
* reminders

---

## Dashboard

* unpaid invoices
* revenue
* monthly overview
* customer statistics

---

## Settings

* numbering schemes
* currencies
* languages
* taxes
* default invoice notes

---

# Future Modules

## Expenses

* upload receipts
* OCR
* categorize
* VAT calculation

---

## Contracts

* templates
* signatures
* renewals

---

## CRM

* customer notes
* communication history
* reminders

---

## Quotes

* create quotations
* convert to invoice

---

## Projects

* customer projects
* milestones
* budgets

---

## Time Tracking

optional

---

## AI Assistant

* draft invoice descriptions
* translate invoices
* detect duplicate invoices
* answer tax-related questions
* customer insights

---

## eFaktúra

* EN16931 XML generation
* Peppol integration
* Digital Postman integration
* compliance status
* XML validation

---

# Functional Requirements

## Company Lookup

Input:

* IČO

Output:

* company name
* address
* legal form
* VAT information

---

## Invoice Engine

Support:

* VAT payer
* non-VAT payer
* reverse charge
* international invoices
* multiple currencies

---

## Templates

* minimalist
* modern
* corporate

Custom colors and logo.

---

## Export

* PDF
* XML
* CSV
* Excel
* accountant export

---

# Non-functional Requirements

* mobile-first
* responsive
* offline capable (PWA)
* fast (<1 second screen transitions)
* accessible
* multilingual
* cloud synced
* secure

---

# Technology Stack

Frontend

* SvelteKit
* Tailwind CSS
* TypeScript

Backend

* Firebase
* Firestore
* Cloud Functions

Storage

* Firebase Storage

Authentication

* Google
* Apple
* Email

PDF

* server-side rendering

Future

* Digital Postman API
* Peppol
* EN16931 XML

---

# Success Metrics

* first invoice created in <60 seconds
* <5 minute onboarding
* <3 clicks to create a repeat invoice
* > 90% successful invoice creation without documentation
* <1% support requests related to invoice creation

---

# Out of Scope (v1)

* double-entry bookkeeping
* payroll
* inventory management
* tax return filing
* ERP
* accounting ledger
* banking license
* Digital Postman implementation
* becoming a Peppol Access Point

---

# Product Principles

1. Simplicity over completeness.
2. Mobile experience is first-class.
3. Every feature must reduce friction.
4. Compliance should happen behind the scenes.
5. Store structured invoice data first; generate PDF and XML as outputs.
6. Design for future e-invoicing without exposing its complexity to users.

---

# Future Vision

The long-term product evolves from an invoicing application into a lightweight operating system for freelancers:

Customer → Proposal → Contract → Invoice → Payment → Expense → Tax Summary → Accountant Export

The invoice is not the destination. It is the entry point into managing an entire small business from a single, modern workspace.
