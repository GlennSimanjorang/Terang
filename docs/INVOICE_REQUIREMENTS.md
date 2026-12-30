# Invoice refinement requirements — R02

Approved implementation baseline for the existing admin-only TERANG CMS invoice module. Refine the two fixed templates in place. The [decision register](INVOICE_DECISIONS.md) records approval and conflicts, the [roadmap](INVOICE_ROADMAP.md) defines acceptance checks, and [progress](INVOICE_PROGRESS.md) tracks delivery and dependencies. The [R00 audit](INVOICE_REFINEMENT_AUDIT.md) describes the starting implementation.

## DEC-01 — Automatic invoice numbering

Manage prefix and next sequence independently for each template in Settings. Show a read-only automatic number. Disallow manual overrides through both UI and API. Correct CMS next-number dispatch so the lookup reaches the preview handler. Report lookup failures clearly. A preview is advisory and consumes nothing. Advance the sequence only on successful creation. Preserve the assigned number on edit, including issue-date changes. Never reuse deleted numbers. Prevent duplicates, accidental resets and stale Settings writes, including during concurrent creation.

## DEC-02 — Stored final PDF

Keep one final PDF per invoice in private storage. Serve that file for download. A successful edit replaces it without version history. Changes to Settings must leave prior files intact. Persisted invoice data and its final PDF must correspond after success, failure or retry. Preserve admin-only access. DEC-11 governs legacy invoices.

## DEC-11 — Explicit legacy PDF generation

Approved Option C. Admins can open existing invoices with no stored PDF. On detail, offer generation only when the stored key is null. Require explicit confirmation in the selected language that the reconstructed PDF may differ from the originally issued document. Opening, previewing, downloading and migrating must never initiate generation.

Use the persisted invoice, stored amounts, available snapshots and available assets. Preserve all billing fields, dates, number, sequence and revision. Store the reconstruction as the authoritative PDF with durable provenance. A subsequent successful edit replaces the file and resets its provenance for the new revision. Keep one current file with no version history. Exclude automatic backfill, bulk generation and replacement of any existing reference, including a missing or corrupt file.

## DEC-03 — Actual PDF preview

Replace independent HTML invoice rendering with the actual PDFKit renderer used for final output. Previewing a draft neither persists an invoice nor allocates a number. Debounce requests, cancel or ignore obsolete responses and keep the last successful preview visible while rendering. Provide enlarged or fullscreen viewing. Verify desktop and mobile performance. For saved invoices, show the stored final document when available to preserve historical appearance.

## DEC-04 — Pricing modes

| Template | Mode | Pricing basis |
|---|---|---|
| TERANG | Fixed Per Item | Each amount = quantity × frequency × unit price |
| PARATAXIS | Package (default) | One price for the whole invoice, regardless of descriptions or sections |
| PARATAXIS | Per Item | Each amount = quantity × unit price |
| PARATAXIS | Per Section | One price per section, counted once regardless of item count |

Use exactly one mode per invoice. Confirm a mode change when pricing data exists. Cancelling preserves the existing mode and data. Sum the applicable priced amounts for the subtotal. Exclude mixed pricing and manual cell merging. Reuse existing models where practical.

## DEC-05 — Optional VAT gross-up

PARATAXIS only, across all three modes. Hide VAT rows when disabled and use the subtotal as the grand total. When enabled, default to an editable 2.5% rate. Show the percentage and automatically calculated read-only VAT amount. Use the client-confirmed formula:

- Grand Total = Subtotal / (1 − VAT Rate / 100)
- VAT Amount = Grand Total − Subtotal

Round consistently to whole IDR. The displayed subtotal plus VAT must equal the displayed grand total. Reject non-finite or negative rates, rates at or above 100%, and unsafe results. Apply the same validation and rounding in the form, server, preview and final PDF.

**Approved R04 precision.** VAT starts disabled. Accept a point or comma and up to two decimal places in the percentage. Store the rate as integer basis points in Invoice.vatBps (2.5% = 250, 1.25% = 125). A null rate means gross-up is disabled. Preserve historical tax amounts under DEC-06. Round the gross total once, half up to whole IDR, then subtract the subtotal to obtain VAT.

**Reference check:** Rp30,000,000 at 2.5% yields Rp769,231 VAT and Rp30,769,231 grand total.

## DEC-06 — Template fields and Settings

| Area | Required behavior |
|---|---|
| Both | Manual customer information per invoice, optional due date, configurable company, contact, bank and relevant branding information. Retain admin history, detail, creation, editing, preview, deletion and download. |
| TERANG | Keep frequency and frequency unit, automatic signature, Equipment Specification and Terms & Conditions. Remove Notes from the form. |
| PARATAXIS | Keep optional Notes. Remove Discount and signature controls and output. Exclude frequency and frequency unit from input, calculations and printed billing. |
| Fixed design | Remove Default Terms Days, logo/footer sizing, tagline and document code controls from the applicable UI. Fix logo/footer dimensions, fonts and colors by template. PARATAXIS uses fixed tagline artwork and document code. |

Preserve legacy compatibility. Hiding a control gives no authority to drop columns or silently reinterpret historical data.

**Historical financial immutability (R04.1, owner approved).** For historical PARATAXIS invoices with non-unit frequency, discount or tax, allow metadata edits only. Lock billing sections and lines in the form and reject changes on the server. Preserve original rows, frequency and units, line amounts, subtotal, adjustments and total. Use saved amounts for viewing, download and explicit reconstruction.

## DEC-07 — Event date and range

Both templates offer Single Date and Date Range via date pickers. Validate end ≥ start. Preserve existing single-date invoices. Format automatically according to each original, including these cases:

| Case | Example |
|---|---|
| Single | 26 JUL 2026 |
| Same month | 26 - 28 JUL 2026 |
| Across months | 30 NOV - 2 DES 2026 |
| Across years | 30 DES 2026 - 2 JAN 2027 |

## DEC-08 — Section tabs and workspace

- TERANG: Informasi → Rincian Tagihan → Equipment → Review.
- PARATAXIS: Informasi → Rincian Tagihan → Review.

Share the create/edit form. Allow free tab movement and retain local state without database autosave. Place the PDF beside the form on desktop and allow form/preview switching on mobile. Keep Save and Cancel sticky. On failed validation, open the relevant tab and navigate to the invalid input. Confirm discarding unsaved changes. Reduce nested cards and borders, preserve CMS conventions and prevent page-level horizontal overflow.

## DEC-09 — Grouped equipment editor

TERANG equipment is unpriced. Enter a category once per group. Support adding, renaming, collapsing, reordering and deleting categories. Confirm deletion of populated groups. Add equipment inside its category, focus the new input, and support editing, removal and reordering. Use an inline table on desktop and compact cards on mobile. Prefer reuse of InvoiceSpecItem where practical. Share suitable grouped controls with PARATAXIS billing while keeping pricing and equipment rules separate.

## DEC-10 — Unit defaults and numeric input

Inherit unit and applicable frequency unit from the preceding item in the same section or category only. First-item defaults are Unit and Day respectively. Quantity and applicable frequency default to 1. Accept point or comma with up to two decimal places. Step by 1 while retaining valid fractional values. Ignore wheel changes. Use suitable mobile keyboards and whole-IDR Rupiah formatting for money. Calculate amount, subtotal, VAT amount and total automatically with matching client/server validation. Apply DEC-04 and DEC-06 where fields differ.

## Visual acceptance against originals

Use the corresponding original design for each template. Verify logo size and position, typography, hierarchy, metadata, margins, tables, page flow and footer at matching scale. The owner accepted the existing substitute fonts for R05A. Original licensed fonts and official registered-mark artwork are deferred improvements. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. Never invent brand assets or silently substitute fonts.

- **TERANG** — Match invoice and payment layout, automatic signature, grouped equipment, footer and Terms & Conditions. Remove unnecessary page breaks and check continuation pages for overlap.
- **PARATAXIS** — Match background, title, total block, payment instructions, tagline artwork and footer. Separate quantity and unit columns. Render each mode and optional VAT percentage and amount. Omit signature.

## Scope boundaries

Exclude a dynamic template builder, customer database, equipment inventory, payment tracking, invoice analytics, mixed pricing, manual cell merging, PDF version history, Excel import, native mobile app, database autosave and full CMS redesign. Defer nonessential improvements until after release.


## R05C bounded owner amendment

R05A passed 30/30. R05B accepted at 24/25 with an exception for scroll and highlight without explicit validation text. TERANG supersedes hidden notes with optional numbered Invoice.notes entries and adds a blue billing summary and content-aware spacing. Retain actual PDF preview. R05C owner-approved at 20/20. R05 complete. Mobile collapse removal and section deletion passed R06 owner acceptance. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

**R05 complete and owner-approved.** R05A 30/30, R05B 24/25, R05C 20/20. Combined 74/75 passed, one accepted exception, zero pending. The owner accepted scrolling to and highlighting the missing required field without explicit validation text.

The approved R06 usability backlog is complete. See [owner results](R06_EXECUTION_REPORT.md#owner-acceptance).

## R06.1 - Workspace and navigation

Use 58% of the desktop split for the form and 42% for the live PDF. Keep the header, section navigation and actions visible while the editor scrolls. On mobile, switch between Form and Preview PDF, preserving the active section and all draft values. Keep enlargement on desktop.

Both templates start with Informasi and Rincian Tagihan and end in read-only Review. TERANG includes Equipment before Review. Place optional Keterangan immediately below Grand Total. Previous, Next and direct navigation remain available with incomplete data. Show progress after interaction, ignoring empty optional fields. Save only from Review. Reveal the first invalid field in its section, scroll, highlight and focus it. Confirm discard through the CMS dialog. Drafts stay local until explicit submission.

## Approved R06 workspace refinements

New quantities and applicable frequencies start at 1. Inherit only units from the last row of the same section or equipment group. Use Unit and Day for the first row. Decimal text accepts comma and point with at most two fractional digits. Arrow keys change values by one. Keep whole-IDR pricing and approved VAT rules.

Confirm deletion of populated billing sections and populated equipment categories. Preserve the last required billing section. Map ordered equipment groups onto the existing specification rows. Keep optional TERANG Keterangan below Grand Total with the approved defaults, 1,000-character normalized limit and CMS confirmation before reset. Preserve PARATAXIS free text. History actions, detail metadata and issuer settings must fit narrow screens.

## R06 owner closeout

**R06 COMPLETE — OWNER APPROVED**

Consolidated manual owner acceptance is complete. R06.1 Workspace & Navigation 10/10 PASS, R06.2 Numeric Input 8/8 PASS, R06.3 Billing & Equipment 10/10 PASS, R06.4 Keterangan 7/7 PASS, R06.5 Responsive & Polish 10/10 PASS, Integration Smoke Check 5/5 PASS. **50/50 PASS, 0 FAIL, 0 PENDING.** The owner verified full CMS navigation and physical mobile keyboard behavior. The earlier 23/23 automated checks are counted separately.

The owner found the module more comfortable to use and approved all agreed functional and usability requirements. Overall aesthetics could improve. Record visual refinement as a non-blocking future backlog candidate outside the approved scope.

Exact source equivalence before the R06.1 encoding incident remains unproven. Targeted functional recovery checks and owner acceptance passed. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

Open gates: R07 final regression, production deployment readiness, Docker private PDF volume persistence and permissions, private PDF routing and build tracing verification, paired database and private PDF storage backup readiness, and R08 client approval and release.


## R07 final QC amendment (FQC-10 to FQC-24)

These owner approvals supersede earlier conflicting presentation requirements, including the point editor, TERANG section controls, dual-column detail and blank-until-valid preview. Earlier numbering, commercial wording, financial rules, legacy locks, media ownership, PDF authority and strict submission requirements continue to apply.

- Settings shows the effective logo and TERANG signature with a thumbnail, provenance and a contextual media action. Saving unrelated fields must preserve media references.
- Selecting either template starts an authenticated, ephemeral PDFKit draft. Incomplete display text may use explicit sample text. Unsafe values must block updates and disclose any retained earlier PDF. Preview must never advance numbering, write receipts, store documents or change the save contract.
- The hybrid editor uses actionable bilingual errors, cross-step focus, compact fields, contextual review links, CMS discard prompts and native browser unload protection. Review covers identity, dates, customer, event, charges, pricing, applicable VAT, equipment, notes and totals.
- TERANG uses one flat list over its original sections. Entries can move across boundaries. Existing groups and their order survive reopening. Enabled Keterangan uses one multiline control with reset confirmation and at most 1000 normalized characters. Nonempty lines become numbered points. Equipment retains category and item arrows. PARATAXIS keeps named sections, all three modes and optional VAT.
- Detail prioritizes the authenticated stored document with compact metadata, navigation, zoom, fit, expansion and document actions. Legacy reconstruction needs explicit authorization. History actions follow the sticky row state. Use the CMS destructive pattern and existing visual references throughout.
- Login localizes missing and malformed fields, generic credential failure, throttling, connectivity and server errors. The authentication and recovery contracts stay in force.


## R07 owner acceptance corrections

The accepted scope is unchanged except for these six corrections. FQC-24A uses consistent CMS arrows, chevrons, destructive trash and secondary plus actions. FQC-12A keeps draft validity and completion independent from error visibility. Blur, Next and Save check the field, current step and full form respectively. Direct tab visits and adding blank rows alone must not produce errors. FQC-12B provides localized inline errors and compact contextual links with focus and scrolling across tabs.

FQC-14A starts stored detail and the Option B modal in Fit Page, using the actual current document page and available space after controls. The editor retains its inline mode. FQC-14B supports the close icon, Escape and an outside click. Preserve the current page and recover the underlying view, scroll and focus. FQC-10A displays effective assets and their origin. Configured and working template images count as available. Warnings belong only to affected cards.
