# Invoice refinement progress

**R02 closed for planning. Next: R03.1 — invoice numbering, API routing and sequence integrity. Implementation has not started.**

| Phase | Status | Evidence |
|---|---|---|
| R00 Existing Implementation Audit | Completed | [Static audit](INVOICE_REFINEMENT_AUDIT.md) |
| R01 Original Invoice Comparison | Completed for planning | Completion supplied in R02 closeout. Original comparison files were not located in this documentation directory. |
| R02 Requirement & Decision Lock | Completed for planning | [Requirements](INVOICE_REQUIREMENTS.md), [DEC-01 through DEC-10](INVOICE_DECISIONS.md), [roadmap and acceptance criteria](INVOICE_ROADMAP.md) |
| R03.1 | Next, unimplemented | Start with baseline verification and DEC-01 when authorized. |
| R03.2–R08 | Pending | Follow the roadmap in order. |

## Open dependencies

| Needed by | Evidence or decision still required |
|---|---|
| R03.1 repository and database baseline | Confirm target revision, local changes, applied migrations and actual issuer/year counters against available records using authorized read-only checks. The audit was already untracked on feature/invoice-refinement at R02 entry. Database state remains unverified. |
| R03.1 sequence safety | Establish how to protect deleted and legacy custom numbers across prefix changes, years and stale writes. Determine what historical deletion evidence survives. Existing uniqueness covers surviving rows only. Preserve existing formats unless separately approved. |
| R03.2–R04 migration compatibility | Verify legacy snapshots, custom numbers, nullable dates, previous tax/discount totals, frequency and item structures before defining migration and edit behavior. Avoid silent recalculation or destructive field removal. |
| R03.3 historical PDFs | Agree how to serve missing legacy files, handle missing historical media and clean up after deletion. A regenerated file may differ from the original. |
| R03.3 database and file consistency | Verify private storage availability, permissions, failure recovery and cleanup. Demonstrate that a failed replacement leaves the prior data and PDF paired. |
| R05 original assets | Locate the R01 originals, matched exports, exact fonts and weights, logos, TERANG signature, PARATAXIS tagline artwork and fixed document code. Verify availability and usage rights. Bundled fonts and fallback rendering in R00 do not establish a match. Flag missing assets before sign-off. |
| R05.5–R06.8 preview performance | Establish representative device, network and document sizes and agree latency targets. Measure rendering, stale responses and memory on desktop and mobile. |

R02 closes requirements only. The [decision register](INVOICE_DECISIONS.md) distinguishes approved outcomes from candidate techniques. No implementation or runtime QC is claimed.
