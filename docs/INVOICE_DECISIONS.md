# Invoice refinement decision register — R02

**Approved for implementation planning.** Each link points to the binding requirement. The [R00 audit](INVOICE_REFINEMENT_AUDIT.md) records earlier behavior. Where the [initial plan](2026-12-14-invoice.md), [v2 brief](2026-12-25-invoice-refinement.md) or audit recommendations differ, the approved decisions below govern future refinement.

| Decision | Approved outcome | Conflict or reason for change |
|---|---|---|
| [DEC-01](INVOICE_REQUIREMENTS.md#dec-01--automatic-invoice-numbering) | Automatic, immutable numbers per template | v2 permits manual entry. Current CMS lookup can show hardcoded examples. Stale sequence writes and deletion leave reuse risks. |
| [DEC-02](INVOICE_REQUIREMENTS.md#dec-02--stored-final-pdf) | One private final file per invoice | Current downloads regenerate with live media. Snapshots alone cannot preserve the issued appearance. |
| [DEC-03](INVOICE_REQUIREMENTS.md#dec-03--actual-pdf-preview) | PDFKit preview and final rendering | HTML preview has separate wrapping and pagination. |
| [DEC-04](INVOICE_REQUIREMENTS.md#dec-04--pricing-modes) | Fixed TERANG pricing and one of three PARATAXIS modes | Existing row prices cannot represent a shared section or package price directly. |
| [DEC-05](INVOICE_REQUIREMENTS.md#dec-05--optional-vat-gross-up) | Client-confirmed PARATAXIS gross-up | v2 removes VAT globally and current saves zero tax. TERANG retains its existing terms text. |
| [DEC-06](INVOICE_REQUIREMENTS.md#dec-06--template-fields-and-settings) | Simplify fields and lock design elements | Current discount, signature, frequency, sizing and master data may exist on older records. Owner approved historical financial immutability in R04.1. For historical PARATAXIS invoices with non-unit frequency, discount or tax, allow metadata edits only. Lock billing sections and lines in the form and reject changes on the server. Preserve original rows, frequency and units, line amounts, subtotal, adjustments and total. Use saved amounts for viewing, download and explicit reconstruction. |
| [DEC-07](INVOICE_REQUIREMENTS.md#dec-07--event-date-and-range) | Support date ranges for both templates | Current single project date must remain readable. |
| [DEC-08](INVOICE_REQUIREMENTS.md#dec-08--section-tabs-and-workspace) | Shared tabbed workspace | Refine the existing long form and responsive preview controls. |
| [DEC-09](INVOICE_REQUIREMENTS.md#dec-09--grouped-equipment-editor) | Ordered category editing | Existing per-row category storage and grouped print output can inform the editor. |
| [DEC-10](INVOICE_REQUIREMENTS.md#dec-10--unit-defaults-and-numeric-input) | Local defaults and consistent numeric entry | Decimal storage and existing money helpers provide a starting point. |
| [DEC-11](INVOICE_REQUIREMENTS.md#dec-11--explicit-legacy-pdf-generation) | Approved Option C. An admin may reconstruct one legacy PDF after confirmation. | Original assets and the issued document may be unavailable. The saved reconstruction can differ from the original. |

## DEC-01 — Approved TERANG presentation

Display the sequence in square brackets after the configured prefix. Canonical `Inv3` appears as `Inv[3]` in Settings, create, edit, history, detail, preview and generated PDF. Preserve existing brackets and legacy references. PARATAXIS keeps its year format. Storage, allocation, uniqueness and deleted-number protection continue to use the canonical value.

Before template selection, show “Pilih template terlebih dahulu” or “Select a template first”. Request a provisional number only after selection. Keep the field read-only and ignore outdated responses.

## Technical options requiring evaluation

These proposals carry no implementation approval. See [open dependencies](INVOICE_PROGRESS.md#open-dependencies) for the evidence needed before choosing.

- Evaluate durable issued-number records or protected sequence bounds plus conditional Settings updates. Check historical gaps, prefix changes and year boundaries before choosing a rule.
- Evaluate request deduplication and edit revision checks to protect parent totals and child rows.
- Evaluate private staged PDF writes with a guarded reference switch and failure cleanup. Assess recovery when either storage system fails. Any temporary staging must respect the single-final-file requirement.
- Evaluate an authenticated draft PDF response and browser PDF viewer against mobile performance and original typography. Preserve the existing renderer and reusable CMS controls wherever practical.


## R05C bounded owner amendment

R05A passed 30/30. R05B accepted at 24/25 with an exception for scroll and highlight without explicit validation text. TERANG supersedes hidden notes with optional numbered Invoice.notes entries and adds a blue billing summary and content-aware spacing. Retain actual PDF preview. R05C owner-approved at 20/20. R05 complete. Mobile collapse removal and section deletion passed R06 owner acceptance. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

**R05 complete and owner-approved.** R05A 30/30, R05B 24/25, R05C 20/20. Combined 74/75 passed, one accepted exception, zero pending. The owner accepted scrolling to and highlighting the missing required field without explicit validation text.

The approved R06 usability backlog is complete. See [owner results](R06_EXECUTION_REPORT.md#owner-acceptance).

## R06.1 - Hybrid invoice navigation

Free section selection and sequential navigation share one mounted editor. Untouched sections have no mark. A circle indicates missing or invalid input and a check indicates completion. Review links back to each applicable editor. Use the existing invoice input schema and native constraints at submission. Keep create receipt keys, edit revisions and historical billing restrictions.

Keep the live PDF alongside the independently scrolling editor on desktop (58/42). Use a mobile Form / Preview PDF switch with page and zoom controls. TERANG Keterangan follows the grand total in billing. The existing PDF renderer and storage contract continue to apply.

## R06 implementation decisions

Use local category IDs and flatten ordered groups only for invoice data. Hydrate contiguous category runs without sorting historical rows. The flat record model cannot store an empty group or distinguish adjacent groups with the same category name after reload. Existing defaults and name filtering apply. The numeric editor accepts both separators and retains decimal precision during keyboard increments. CMS confirmation covers populated removals and restoring default Keterangan. Use language-independent action selectors for history and keep stored PDF access in detail.

## R06 owner closeout

**R06 COMPLETE — OWNER APPROVED**

Consolidated manual owner acceptance is complete. R06.1 Workspace & Navigation 10/10 PASS, R06.2 Numeric Input 8/8 PASS, R06.3 Billing & Equipment 10/10 PASS, R06.4 Keterangan 7/7 PASS, R06.5 Responsive & Polish 10/10 PASS, Integration Smoke Check 5/5 PASS. **50/50 PASS, 0 FAIL, 0 PENDING.** The owner verified full CMS navigation and physical mobile keyboard behavior. The earlier 23/23 automated checks are counted separately.

The owner found the module more comfortable to use and approved all agreed functional and usability requirements. Overall aesthetics could improve. Record visual refinement as a non-blocking future backlog candidate outside the approved scope.

Exact source equivalence before the R06.1 encoding incident remains unproven. Targeted functional recovery checks and owner acceptance passed. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

Open gates: R07 final regression, production deployment readiness, Docker private PDF volume persistence and permissions, private PDF routing and build tracing verification, paired database and private PDF storage backup readiness, and R08 client approval and release.

## R07 final QC decisions (owner approved, FQC-10 to FQC-24)

- Follow Users for tables and menus, Website Settings for fields and grouping, Media Library for artwork, SEO for validation and sticky controls, and the CMS confirmation dialog for navigation and destructive decisions.
- Reuse the artwork resolver. Use progressive preview Option B through PDFKit and PDF.js. Only the preview endpoint can substitute missing display text. Revalidate normalized data with the original constraints. Retain the 900 ms update delay, stale-request protection, and native browser unload protection.
- Prefer the stored PDF to duplicate detail tables. Keep legacy provenance. Coordinate the sticky actions cell with the entire hovered row. Adopt a structured editor and read-only review.
- Use the CMS prompt for editor exits and specific login errors without disclosing account existence.
- Keep normalized line persistence behind one optional TERANG textarea. Keep equipment arrows (Option A). Flatten TERANG billing visually while retaining group identity on disk. Keep PARATAXIS section management. No migration or drag and drop.


## R07 acceptance decision

Owner outcome recorded as 5/6 PASS, 0 FAIL and 1 PENDING for physical mobile testing. Desktop and mobile emulation remain local QA evidence. FQC-24A retains manual arrow ordering and existing deletion safeguards. FQC-12A and FQC-12B separate validity from field interaction and keep error links available after explicit validation. FQC-14A uses Option B with the existing PDF.js page renderer. FQC-14B uses the shared CMS dialog with outside dismissal enabled for this viewer only. FQC-10A relies on the renderer-aware status and keeps issuer media references unchanged. No new feature phase was opened.
