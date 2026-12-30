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

## R05 — PDF visual refinement (complete)

**R05.1 through R05.4 and consolidated R05A.1 are owner-approved and complete.** Combined visual acceptance passed 30/30 with zero failures and zero pending checks. The owner accepted the substitute fonts and corrected PARATAXIS logo size. Original licensed fonts and official registered-mark artwork are deferred. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. See [owner closeout](INVOICE_PROGRESS.md#r05a-owner-closeout).

**R05 complete and owner-approved.** R05A 30/30, R05B 24/25, R05C 20/20. Combined 74/75 passed, one accepted exception, zero pending. The owner accepted scrolling to and highlighting the missing required field without explicit validation text. See the [R05B execution report](R05B_EXECUTION_REPORT.md).


| Subphase | Acceptance criteria |
|---|---|
| R05.1 (approved and complete) TERANG branding and invoice layout | Compare logo bounds, fonts, metadata, margins and billing table with the original. Record any missing assets. |
| R05.2 (approved and complete) TERANG equipment and pagination | Check empty, short and long groups, signature clearance, payment, footer and terms. Verify no clipped rows, overlaps or redundant pages. |
| R05.3 (approved and complete) PARATAXIS branding and layout | Compare background, title, logo, fonts, metadata and separate quantity/unit columns against the original. |
| R05.4 (approved and complete) PARATAXIS pricing and footer | Check each pricing mode with VAT on/off, payment, total, fixed tagline and footer. Verify signature absence. Use a slash with spaces between venue and event date in both preview and generated PDF, matching the owner reference: MENARA ASTRA / 30 NOV - 2 DES 2026. |
| R05.5 Actual PDF preview (owner-approved) | Verify PDFKit parity for identical inputs, no writes or allocation, debouncing, stale-response rejection, retained last success and enlarged view. Record desktop/mobile timings. |
| R05.6 Original versus generated PDF comparison (owner-approved) | Compare matched cases page by page at equal scale for both templates. Record discrepancies and resolve visual blockers. |

## R06 COMPLETE — OWNER APPROVED

| Owner manual acceptance | Result |
| --- | --- |
| R06.1 Workspace & Navigation | 10/10 PASS |
| R06.2 Numeric Input | 8/8 PASS |
| R06.3 Billing & Equipment | 10/10 PASS |
| R06.4 Keterangan | 7/7 PASS |
| R06.5 Responsive & Polish | 10/10 PASS |
| Integration Smoke Check | 5/5 PASS |
| **Total** | **50/50 PASS, 0 FAIL, 0 PENDING** |

The approved five-subphase sequence replaces the original eight planning labels. The owner verified full CMS navigation and physical mobile keyboards. Visual polish remains a non-blocking future candidate.

Exact source equivalence before the R06.1 encoding incident remains unproven. Targeted functional recovery checks and owner acceptance passed. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

Open gates: R07 container and server verification, owner approval and subsequent R08 client sign-off and release.

## R07 — Final QC and regression

Pass both admin workflows end to end, deny unauthorized access, reconcile saved totals and files, repeat legacy and failure cases and verify shared CMS navigation and media behavior. Record evidence and resolve release blockers.

**LOCAL REGRESSION READY — DEPLOYMENT GATES PENDING**

Local paired restore and targeted verification passed. Container recreation, private storage permissions, restore on the deployment stack and owner acceptance remain pending. See [R07 results](R07_EXECUTION_REPORT.md).

### R07-FQC - owner inspection pending

Review the [bounded refinements](R07_FQC_EXECUTION_REPORT.md) before the final consolidated regression and production build. Deployment gates remain outstanding.

## R08 — Client approval and release

Obtain client sign-off on both matched outputs and CMS workflows. Verify deployment, private storage access, migration compatibility and recovery readiness before release. Confirm post-release invoice access and downloads.


## R05C bounded owner amendment

R05A passed 30/30. R05B accepted at 24/25 with an exception for scroll and highlight without explicit validation text. TERANG supersedes hidden notes with optional numbered Invoice.notes entries and adds a blue billing summary and content-aware spacing. Retain actual PDF preview. R05C owner-approved at 20/20. R05 complete. Mobile collapse removal and section deletion passed R06 owner acceptance. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

## R07 final refinement checkpoint

FQC-10 through FQC-24 implemented locally. See [final QC evidence and the six owner scenarios](R07_FQC_EXECUTION_REPORT.md#final-refinement). Owner acceptance, the post-acceptance regression and production build, deployment and recovery verification are pending. Drag and drop remains deferred. R08 has not started.


## R07 owner correction checkpoint

5/6 PASS, 0 FAIL, 1 PENDING for physical mobile. Owner correction review is confined to FQC-24A, FQC-12A, FQC-12B, FQC-14A, FQC-14B and FQC-10A. See [the short correction review](R07_FQC_EXECUTION_REPORT.md#owner-corrections). Physical acceptance and deployment gates remain open. R08 has not started.
