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
