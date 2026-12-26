# Invoice refinement roadmap

[Approved requirements](INVOICE_REQUIREMENTS.md) define behavior. [Progress](INVOICE_PROGRESS.md) tracks completion and blockers. Acceptance checks below describe future evidence.

| Planning milestone | Status |
|---|---|
| R00 Existing Implementation Audit | Completed |
| R01 Original Invoice Comparison | Completed |
| R02 Requirement & Decision Lock | Completed |

## R03 — Backend stabilization (completed locally)

| Subphase | Acceptance criteria |
|---|---|
| R03.1 Numbering, API routing and sequence integrity | Both CMS and direct next-number routes return the correct candidate without consuming it. Verify read-only UI and API rejection of overrides, independent prefixes, year boundaries, failed creates, parallel creates, edits, deletion and stale Settings saves under DEC-01. |
| R03.2 Concurrent updates and duplicate submissions | Retry one create intent and verify one invoice. Race two edits and verify one coherent set of children and totals, with explicit conflict handling. |
| R03.3 Private PDF storage and historical lifecycle | Verify admin-only access, stable download after Settings changes, edit replacement and recovery after render, file or database failure. Exercise the agreed legacy and deletion policy. |
| R03.4 Targeted backend QC | Record results for authorization, routing, transaction rollback, concurrency, number reuse, legacy reads and stored PDF consistency. Resolve critical failures. |

## R04 — Template and business logic (approved and completed)

Closed after R04.1 passed 23/23 and combined R04.2 through R04.5 passed 38/38. Local migrations 14 through 16 and historical integrity checks passed.

| Subphase | Acceptance criteria |
|---|---|
| R04.1 Fields and Settings (approved and closed) | Owner passed 23/23 including browser, media selection and DEC-06 historical financial immutability. |
| R04.2 (approved and completed) Three pricing modes | Verify TERANG factors and all PARATAXIS modes, package default, switch confirmation and cancellation. Reopen each invoice and reconcile prices and totals. |
| R04.3 (approved and completed) VAT gross-up | Reproduce DEC-05 reference totals in every mode. Check edited rates, rounding, disabled rows and invalid inputs. |
| R04.4 (approved and completed) Event date and range | Match all four DEC-07 examples, reject reversed ranges and reopen legacy dates correctly. |
| R04.5 (approved and completed) Business logic QC | Compare form, API and persisted results for fractional factors, pricing transitions, VAT boundaries and legacy records. |

## R05 — PDF visual refinement

**R05.1 through R05.4 and consolidated R05A.1 are owner-approved and complete.** Combined visual acceptance passed 30/30 with zero failures and zero pending checks. The owner accepted the substitute fonts and corrected PARATAXIS logo size. Original licensed fonts and official registered-mark artwork are deferred. Distribution authorization for both existing PARATAXIS crops remains an open release gate. See [owner closeout](INVOICE_PROGRESS.md#r05a-owner-closeout).

R05.5 and R05.6 remain pending. Current HTML preview differences are expected until R05.5 provides actual PDF preview.


| Subphase | Acceptance criteria |
|---|---|
| R05.1 (approved and complete) TERANG branding and invoice layout | Compare logo bounds, fonts, metadata, margins and billing table with the original. Record any missing assets. |
| R05.2 (approved and complete) TERANG equipment and pagination | Check empty, short and long groups, signature clearance, payment, footer and terms. Verify no clipped rows, overlaps or redundant pages. |
| R05.3 (approved and complete) PARATAXIS branding and layout | Compare background, title, logo, fonts, metadata and separate quantity/unit columns against the original. |
| R05.4 (approved and complete) PARATAXIS pricing and footer | Check each pricing mode with VAT on/off, payment, total, fixed tagline and footer. Verify signature absence. Use a slash with spaces between venue and event date in both preview and generated PDF, matching the owner reference: MENARA ASTRA / 30 NOV - 2 DES 2026. |
| R05.5 Actual PDF preview | Verify PDFKit parity for identical inputs, no writes or allocation, debouncing, stale-response rejection, retained last success and enlarged view. Record desktop/mobile timings. |
| R05.6 Original versus generated PDF comparison | Compare matched cases page by page at equal scale for both templates. Record discrepancies and resolve visual blockers. |

## R06 — CMS form and UX refinement

Backlog for R06.2: resolve the existing react-hooks/set-state-in-effect finding at the synchronous numbering lookup reset in components/cms/invoice-form.tsx. Verify that changing issuer or issue date never displays a stale number or consumes a sequence.

| Subphase | Acceptance criteria |
|---|---|
| R06.1 Workspace and Section Tabs | Verify DEC-08 tab order, free navigation and retained create/edit state without autosave. |
| R06.2 Invoice, customer and event | Verify read-only number, manual customer entry, optional due date, date pickers and navigation to invalid fields. |
| R06.3 Billing and pricing editor | Confirm totals follow the active mode, switching prompts protect entered data and PARATAXIS excludes frequency. Change only the PARATAXIS add-section title placeholder from EQUIPMENT to SHOW MANAGEMENT to reflect the live performance collective. Keep the title editable and never save the placeholder as a default or require that wording. |
| R06.4 Grouped Equipment Editor | Exercise DEC-09 category and item operations, ordering, new-row focus and populated-delete confirmation on both layouts. Verify no prices. |
| R06.5 Default Unit and Numeric Input | Check same-group inheritance, first-row defaults, both decimal separators, fractional steps, wheel protection, mobile keyboards and Rupiah validation. |
| R06.6 Sticky action bar and preview | Save and Cancel remain reachable. Confirm dirty exit, desktop split view, mobile switching and enlarged preview without state loss. |
| R06.7 History, Detail and Settings | Verify search, filters, pagination, edit, deletion confirmation, protected stored downloads and isolated template settings. |
| R06.8 Mobile, responsive and browser zoom QC | Check phone, tablet and desktop with zoom and software keyboard. Verify readable controls and no page-level horizontal overflow. |

## R07 — Final QC and regression

Pass both admin workflows end to end, deny unauthorized access, reconcile saved totals and files, repeat legacy and failure cases and verify shared CMS navigation and media behavior. Record evidence and resolve release blockers.

## R08 — Client approval and release

Obtain client sign-off on both matched outputs and CMS workflows. Verify deployment, private storage access, migration compatibility and recovery readiness before release. Confirm post-release invoice access and downloads.
