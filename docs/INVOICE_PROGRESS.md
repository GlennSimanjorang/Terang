# Invoice refinement progress

**R03.1 local migration and final numbering presentation verified. Production remains outside this approval.**

| Phase | Status | Evidence |
|---|---|---|
| R00 Existing Implementation Audit | Completed | [Static audit](INVOICE_REFINEMENT_AUDIT.md) |
| R01 Original Invoice Comparison | Completed for planning | Completion supplied in R02 closeout. Original comparison files were not located in this documentation directory. |
| R02 Requirement & Decision Lock | Completed for planning | [Requirements](INVOICE_REQUIREMENTS.md), [DEC-01 through DEC-10](INVOICE_DECISIONS.md), [roadmap and acceptance criteria](INVOICE_ROADMAP.md) |
| R03.1 | Isolated checks and local migration verified | [DEC-01](INVOICE_REQUIREMENTS.md#dec-01--automatic-invoice-numbering) · see below |
| R03.2–R08 | Pending | Follow the roadmap in order. |

## R03.1 — Numbering and sequence integrity

**Baseline.** Branch feature/invoice-refinement at 2011443, pre-existing untracked R00 audit preserved. Prisma validated and reported all nine original migrations current before edits. Read-only checks reached local PostgreSQL with a development/test database label. TERANG Inv, continuous year 0, last 2, two surviving invoices. PARATAXIS INV, 2026, last 1, one surviving invoice. No custom flags or prefix mismatches in those records. Counters alone cannot reconstruct previously deleted strings, historical resets or former prefixes.

| Scope | Changed files and decisions |
|---|---|
| NUM-01/02 | `app/api/cms/[...path]/route.ts`, `app/api/v1/admin/invoices/next-number/route.ts`, `components/cms/invoice-form.tsx`. Dispatch the exact path before detail, validate dates and display advisory server results with loading/error feedback. |
| NUM-03/06 | `lib/server/invoice-numbering.ts`, `lib/server/invoices.ts`, `lib/server/invoice-schemas.ts`. Preview and creation share a candidate search. Preview reads a consistent snapshot. Creation locks the issuer before reading its prefix and commits the counter with the invoice. Both write schemas reject number overrides. Edits retain historical numbers. |
| NUM-04 | `components/cms/invoice-masters.tsx`, `lib/server/invoice-masters.ts`, `app/api/v1/admin/issuers/[id]/route.ts` and its `sequence/route.ts`. Omit untouched numbering. Explicit edits carry year, expectedPrefix, expectedLastNumber, numberPrefix and nextNumber. Both PUT paths use the same locked validation. Older unguarded payloads need updating. Prefix and counter changes in the issuer PUT share its transaction. |
| NUM-05 | `prisma/schema.prisma` and `prisma/migrations/20261226000000_invoice_number_retention/migration.sql`. Live uniqueness ends on hard deletion. An additive table keyed by issuer and full number plus a deletion trigger retains that key in the deleting transaction. Checks cover legacy custom strings, compact prefix ambiguities and yearly numbers. |

**Deployment dependency.** For future environments pause writes, drain old workers, verify a fresh backup, apply the retention migration before starting compatible code and smoke-test before resuming writes. Keep retirement keys and the trigger during recovery. Previously deleted numbers with no surviving evidence cannot be reconstructed.

**Checks performed.** Prisma schema validation, TypeScript no-emit, git diff whitespace check and 10 focused invoice math tests passed. An isolated in-memory harness exercised CMS/direct lookup with mock sessions and roles, both formats, repeated previews, simulated rollback and serialized creates, backward/stale changes, live and retired collisions, Settings omission and strict input. Edit preservation was inspected statically. The harness simulated transaction ordering and retirement. It cannot establish PostgreSQL locking, trigger execution or rollback.

### R03.1B — Isolated PostgreSQL verification

- PostgreSQL 16.16, custom archive `%LOCALAPPDATA%\TerangBackups\r031-20261226141928Z.dump`. Dump and archive listing succeeded. Restored into the newly created `terang_invoice_r031_test` with process-only connection overrides. Name verified before deployment and test writes. Source connections used read-only checks and backup.
- Only the retention migration was pending. Deployment succeeded on the copy, Prisma current (10 completed). Full invoice and sequence snapshots matched across restore and migration, including all three issuer/number pairs and both counters. Composite key and enabled BEFORE DELETE row trigger verified. All three original invoices opened via getInvoice.
- **31 passed, 0 failed, 0 outstanding integration cases** using a temporary Node harness with real PostgreSQL, Prisma services and route handlers. Six role checks covered anonymous/editor/admin on direct and CMS lookup with signed application sessions in Next request context. Seven allocation and compatibility cases covered repeated lookup, continuous and yearly scopes, forced FK rollback, six parallel creates, edit and override rejection. Six deletion/collision cases covered rollback, application DELETE, custom retirement, live and deleted collisions and prefix changes. Seven Settings checks covered unrelated updates, backward/forward changes, stale writes on both paths, four races and independent counters. Five additional checks covered yearly edit through PUT, Settings-first contention, editor denial, ambiguous compact prefixes and preservation of original records. Setup issues with the harness were resolved before the passing run.
- Isolated database retained with QC fixtures (22 invoices, four retired keys). Temporary test sessions revoked. No application or migration fixes. Browser QC remains pending. Use an isolated app process with DATABASE_URL scoped to the test database. Check lookup loading/error, read-only provisional number, saved number after edits, both templates and stale Settings across two tabs. Keep the original database unmigrated pending separate approval.

### R03.1C — Local development migration

- Verified feature/invoice-refinement, loopback PostgreSQL 16.16, terang_dev, no running TERANG instances or other target sessions. Prior archive readable. Fresh custom backup `%LOCALAPPDATA%\TerangBackups\r031c-20261226143230431Z.dump` passed archive listing and full extraction to NUL.
- Only `20261226000000_invoice_number_retention` was pending. Its checksum matched the isolated deployment. Prisma migrate deploy succeeded locally, all 10 current. Verified the composite key and enabled BEFORE DELETE trigger.
- All three invoices remained readable. Full invoice and sequence snapshots matched before migration, after deployment and after lookups. TERANG Inv1 and Inv2, continuous counter 2. PARATAXIS INV/2026/0001, 2026 counter 1.
- Before deployment the retention query failed with PostgreSQL 42P01 (missing relation). After deployment the authenticated CMS GET handler returned HTTP 200 for both Settings and Create query shapes on each template, Inv3 and INV/2026/0002. No number consumed. Restart the local development server and confirm both screens in an admin browser session. No production or isolated database changes during this rollout.

### R03.1 — Final numbering polish

- [DEC-01 presentation](INVOICE_DECISIONS.md#dec-01--approved-terang-presentation) uses displayInvoiceNumber in the shared PDF model, Settings and history. Create, edit, detail, current preview and PDFKit use the model number. History receives the configured prefix to distinguish numeric prefix endings from the sequence.
- Isolated Edge component checks with controlled API responses passed for the bilingual initial prompt, zero initial lookups, loading, success, failure, rapid switching, stale responses, read-only values, Settings, history, detail, edit and preview. TypeScript no-emit and all 19 focused invoice math/model tests passed.
- Read-only local verification rendered three in-memory PDFs with PDFKit. Text calls contained Inv[1], Inv[2] and INV/2026/0001. Invoice records and counters matched before and after (TERANG 2, PARATAXIS 2026 1). No database writes or migration. Full live browser workflow remains outside these isolated checks.

### R03.1 — Create form default

New invoices now default to TERANG. The template key drives the selected card, issuer lookup, submitted issuer and preview. Resolving the issuer leaves the form pristine. The bilingual hint explains switching before save. The initial selection prompt above describes the earlier behavior.

Focused verification passed. Isolated Edge checks with controlled responses covered reversed issuer order, TERANG highlighting, one initial lookup, loading, read-only provisional number, preview, PARATAXIS switching, stale responses, failure and recovery, and locked edits for both templates without lookup. Two authenticated read-only local CMS lookups returned Inv3 with unchanged invoice and sequence snapshots. TypeScript no-emit passed.

## Open dependencies

| Needed by | Evidence or decision still required |
|---|---|
| R03.2–R04 migration compatibility | Verify legacy snapshots, custom numbers, nullable dates, previous tax/discount totals, frequency and item structures before defining migration and edit behavior. Avoid silent recalculation or destructive field removal. |
| R03.3 historical PDFs | Agree how to serve missing legacy files, handle missing historical media and clean up after deletion. A regenerated file may differ from the original. |
| R03.3 database and file consistency | Verify private storage availability, permissions, failure recovery and cleanup. Demonstrate that a failed replacement leaves the prior data and PDF paired. |
| R05 original assets | Locate the R01 originals, matched exports, exact fonts and weights, logos, TERANG signature, PARATAXIS tagline artwork and fixed document code. Verify availability and usage rights. Bundled fonts and fallback rendering in R00 do not establish a match. Flag missing assets before sign-off. |
| R05.5–R06.8 preview performance | Establish representative device, network and document sizes and agree latency targets. Measure rendering, stale responses and memory on desktop and mobile. |

R02 closed planning. See the [decision register](INVOICE_DECISIONS.md) for the approved outcomes.
