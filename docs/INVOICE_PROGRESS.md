# Invoice refinement progress

**R06 COMPLETE — OWNER APPROVED**

Consolidated manual owner acceptance is complete. R06.1 Workspace & Navigation 10/10 PASS, R06.2 Numeric Input 8/8 PASS, R06.3 Billing & Equipment 10/10 PASS, R06.4 Keterangan 7/7 PASS, R06.5 Responsive & Polish 10/10 PASS, Integration Smoke Check 5/5 PASS. **50/50 PASS, 0 FAIL, 0 PENDING.** The owner verified full CMS navigation and physical mobile keyboard behavior. The earlier 23/23 automated checks are counted separately.

The owner found the module more comfortable to use and approved all agreed functional and usability requirements. Overall aesthetics could improve. Record visual refinement as a non-blocking future backlog candidate outside the approved scope.

Exact source equivalence before the R06.1 encoding incident remains unproven. Targeted functional recovery checks and owner acceptance passed. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

Open gates: R07 final regression, production deployment readiness, Docker private PDF volume persistence and permissions, private PDF routing and build tracing verification, paired database and private PDF storage backup readiness, and R08 client approval and release.

## R05 final owner closeout

**R05 complete and owner-approved.** R05A 30/30, R05B 24/25, R05C 20/20. Combined 74/75 passed, one accepted exception, zero pending. The owner accepted scrolling to and highlighting the missing required field without explicit validation text.

The owner approved the TERANG hybrid table and summary, dynamic spacing, payment and signature, optional Keterangan defaults, edits, ordering, reset, toggle retention and persistence, normal three-page layout, complete specification and terms, actual preview and download consistency, and PARATAXIS website typography and business behavior.

The approved R06 usability backlog is complete. See [owner results](R06_EXECUTION_REPORT.md#owner-acceptance).

R06 owner acceptance is complete. R07 regression, client sign-off and deployment readiness remain open.

## R04 - Approved, completed and closed

R04.1 passed its separate 23/23 owner checks. The owner approved R04.2 through R04.5 together with **38/38 passed, 0 failed, 0 skipped, 0 pending**.

| Owner acceptance area | Passed |
|---|---:|
| TERANG regression | 5/5 |
| PARATAXIS pricing modes | 10/10 |
| VAT | 8/8 |
| Event date range | 8/8 |
| Historical and PDF integrity | 7/7 |

The two non-blocking owner refinements are recorded in R05.4 and R06.3 of INVOICE_ROADMAP.md. R05.4 is owner-approved and complete. R06.3 subsequently passed owner acceptance.

## R04.5 - Approved and completed

- Both local Prisma consumers closed normally. Confirmed zero other database connections, loopback local_database public, all 13 original migration checksums and exactly pricing, VAT and event range pending. Verified the baseline again after backup and before deployment.
- Matched backup at private-backup includes the database dump, private.zip, baseline.json, listing.txt and checksums.csv. Custom dump listing and full extraction to NUL passed. Extracted and hashed all four PDFs. Verified backup SHA-256 values again after smoke checks.
- npx.cmd prisma migrate deploy applied 14 through 16 in order. npx.cmd prisma generate succeeded with 6.19.3. Status current, 16 checksums verified, generated schema diff empty, repository TypeScript no-emit passed.
- Compared all original columns before and after deployment and after read-only smoke. Five invoices including financial fields, legacy dates, revisions, references, provenance and snapshots, nine sections, 14 items, 22 spec rows, two counters, zero retired numbers and two receipts were identical. Four private file hashes matched. All original modes ITEM, all new prices, rates and end dates null. Five detail and preview reads matched totals and defaults. Four private references returned PDF bytes. App and Studio left closed for restart on the generated client.

- Isolated local_database with dedicated temporary storage reached 16 migrations. Generated an isolated client in node_modules to avoid replacing a loaded Windows engine. Existing fixture retained null rate and end date. A rejected historical VAT/line edit retained its key. Reused R03 and R04.2 checks for original numbering protections, historical values, pricing transitions and private downloads.
- Four isolated saves produced [invoice reference withheld] through 0016 and [local number]. Four fractional lines in Per Item, two priced sections and one package each yielded 30,000,000. Default VAT gave 769,231 and 30,769,231. Editing to 1.25% yielded 30,379,747. Disabling restored 30,000,000. TERANG yielded 60,000,000 and rejected VAT. Reload, reversed-range rejection, cross-year to single date, PDFKit text checks against preview, replay, changed digest conflict, stale revisions and changed private PDF keys and bytes passed.
- Edge component QC with isolated data verified 2.5% initial rate, comma 1.25% preview, invalid 100% warning and cross-year display. Focused math/model tests 22 passed. TypeScript passed with paths pointed at the isolated generated client. Targeted ESLint still flags the existing synchronous numbering effect at invoice-form.tsx:336. Whitespace check passed.
- Release gates remain Docker recreation, production volume permissions and private routing.

## R04.4 - Approved and completed

Both templates use optional projectEndDate DATE alongside projectDate. A shared date-only formatter passed all four DEC-07 cases. Range validation runs before save and in PostgreSQL. The 22 focused tests passed. Issue and due dates keep their own formatting.

## R04.3 - Approved and completed

Nullable vatBps distinguishes approved gross-up from historical adjustments. Enabled defaults to 250 basis points with two percentage decimals, disabled sends null. Integer division rounds once and subtracts the subtotal. The 11 focused math checks passed including DEC-05, overflow and invalid rates. Combined persistence QC passed.

## R04.2 - Approved and completed

Baseline on feature/invoice-refinement was clean at da159ad (R04.1 closed 23/23). Read-only loopback local_database check returned 13 finished migrations. Migration 14 was first rehearsed on fresh loopback local_database. Private test files are under isolated-storage Retain the fixture database and directory together.

### Behavior and compatibility

- DEC-04. New PARATAXIS forms start in Package. Package counts one invoice price, Per Section counts each section once and Per Item sums rounded quantity times price. TERANG stays on Per Item with frequency. Existing quantity precision, half-up rounding and whole-IDR limits apply. The server rejects conflicting prices, accepts zero and writes zero to required inactive item money columns. No conversion or allocation. The strict submission body includes mode and scoped prices. Existing number allocation, receipt locking, revision checks, nested writes and private PDF lifecycle are reused.
- Migration 20261227000000_invoice_pricing adds Invoice.pricingMode (enum ITEM, PACKAGE, SECTION with ITEM as the compatibility default), nullable Invoice.packagePrice and InvoiceSection.sectionPrice (BIGINT with range checks). A check ties package price presence to PACKAGE. Server validation enforces section scope. Existing item prices stay in place. No historical recalculation or PDF generation during migration.
- The bilingual selector confirms populated changes before applying them. Cancellation preserves the draft. Inactive prices can be recovered by switching back during that draft. Only active prices are saved. DEC-06 locks mode and lines for historical PARATAXIS frequency, discount or tax exceptions. Metadata edits retain stored rows, adjustments and totals.
- Preview and PDF use descriptive rows with a single package amount in the subtotal position, one section amount beside each title, or individual prices and amounts. Totals allow extra width for large IDR values. R05A subsequently refined the generated PDF.

### Verification

- Deployed 13 baseline migrations, inserted a synthetic historical record, then deployed 14. Verified ITEM, subtotal 200, total 190 and original PDF key before deliberate edit. Fixture used a reference placeholder, so replacement logged a cleanup warning for qc.pdf. Separate generated documents exercised real private files. Confirmed enabled invoice_number_retention trigger. R03 and R04.1 supply prior numbering, retired number, reconstruction, provenance and authorization evidence.
- Isolated service checks passed for create, reload, edit, same-key replay and stale edits in all modes. Two sections with two items each yielded Package 321, Per Section 300, Per Item 608 (four rounded 151.5 amounts) and TERANG 1200. Verified changed-price submission conflict, zero Package, Package to Per Section replacement, negative/fractional/oversized prices, inactive values, TERANG guard, historical mode/row rejection and metadata edit with preserved frequency and total.
- Authenticated download handler returned byte-identical private PDFs for all three modes. PDFKit instrumentation checked 90 descriptions across four pages per mode, section amount counts, package scope and large amount widths. Fixed an oversized total found in that check. Visual print inspection remains an owner check.
- Edge component checks using controlled issuer responses and an isolated saved invoice passed default Package, cancellation, confirmation, conditional controls, preview package label and section price retention. TypeScript no-emit and 20 focused math/model tests passed. Targeted lint reports the existing synchronous numbering effect in invoice-form.tsx. Git whitespace check passed.
- Files changed: prisma/schema.prisma and prisma/migrations/20261227000000_invoice_pricing/migration.sql, lib/server/{invoice-schemas,invoices,invoice-pdf-model,invoice-pdf}.ts, components/cms/{invoice-form,invoice-preview}.tsx, scripts/invoice-pdf-model.test.mjs and this log.

The combined local deployment above resolved the earlier Windows engine lock. Production release gates remain open.

## R04.1 - Approved and closed

- Started clean on feature/invoice-refinement after R03 closeout d14f56f and implementation dbc232d. Development ledger read only, 13 completed migrations. No schema change, backfill or migration.
- TERANG retains quantity x frequency x unit price, frequency units, specifications, terms and automatic signature. Notes are hidden, ignored on create and preserved on edit. PARATAXIS keeps section titles and optional notes. New billing uses quantity x unit price. Frequency and its unit persist as null, discount is zero and signature is omitted. Both retain customer, dates, event, payment and automatic numbering.
- Settings retain business, contact, bank, prefix and next number, both logos and TERANG signature and signatory. Removed default terms, resize handles, tagline, document code and PARATAXIS signature configuration. Existing size defaults and template codes apply to new snapshots. No new artwork. Legacy invoice request keys remain parseable for submission digests. Server resolves template from issuer and ignores stale overrides.
- Owner decision during R04.1: lock historical PARATAXIS billing with non-unit frequency or adjustments. Compare submitted section and item details on the server, reject changed lines and keep saved rows, amounts and adjustments on metadata edits. Existing snapshots and PDF reads retain legacy behavior. Only a successful deliberate edit replaces the authoritative PDF.
- Changed CMS invoice-form.tsx, invoices.tsx and invoice-masters.tsx, admin issuers/[id]/route.ts, lib/server invoices.ts, invoice-schemas.ts, invoice-math.ts, invoice-masters.ts and invoice-pdf-storage.ts, scripts/invoice-storage.test.ts and this log.
- PASS. Guarded loopback PostgreSQL test database, 13 migrations, fresh private temporary directories. Adapted storage harness in memory with sandbox account lookup stub and prior R03 restart evidence. TERANG 2 x 3 x 100 = 600 and hidden notes discarded. PARATAXIS 2 x 100 = 200 despite frequency 3 and discount 75. Both published and downloaded PDFs. Reused R03 numbering, receipt replay, stale revision, deletion and checksum coverage. Synthetic legacy 600 less 75 reconstructed at 525. Changed billing rejected with bytes intact. Metadata edit preserved complete rows and total at revision one. Initial fixture exposed unconditional section deletion, fixed and retested.
- Settings schema and template mapping checks, 19 math/model tests, TypeScript and diff checks passed. Targeted ESLint flagged the existing synchronous number lookup reset in invoice-form.tsx (react-hooks/set-state-in-effect). Browser acceptance and actual media picking remain manual. No known backend blocker. Docker recreation, private mount permissions and production routing remain release gates.

### Owner acceptance passed 23/23

TERANG 6/6, PARATAXIS 7/7, Invoice Settings 8/8 and Historical Compatibility 2/2. The owner approved browser behavior and retained logo and signature media selection.

**R03.3 officially approved and closed. Owner manual acceptance passed 21/21.**

| Owner acceptance area | Passed |
|---|---:|
| Invoice History & Detail | 4/4 |
| Create & Download | 5/5 |
| PDF Persistence | 3/3 |
| Edit Invoice | 4/4 |
| Legacy PDF Generation | 5/5 |
| **Total** | **21/21** |

## R03.4 — Local backend acceptance passed

- Clean feature/invoice-refinement at dbc232d includes R03.2 and R03.3. Local local_database public ledger showed 13 completed migrations. Generated Prisma schema matched source ignoring whitespace. Development had four PDF references since the earlier zero-key snapshot. Read only.
- Reused R03.1 isolated allocation, independent previews, immutable numbers and retirement checks, R03.2 concurrency and browser evidence for nested rollback, durable receipts and deleted replay, R03.3A/B for reconstruction without revision changes, replacement and provenance reset, CMS dispatch, admin downloads, 401/403, public 404, checksum errors and visible feedback. Owner 21/21 and matched restore evidence retained.
- PASS. Verified loopback local_database public with 13 migrations and fresh temporary private storage before fixtures. In-memory storage test variant checked extracted PDF text against project, displayed number and total for [local number] ([local number], 100), [invoice reference withheld] (100) and winning [local number] revision one (left, 101). Replay preserved ID, key, bytes, single file and counter. Failed publication rolled back receipt and allocation. One edit won, stale retries preserved replacement bytes. Deletion cleanup and unavailable storage behavior passed.
- No product failures or local blockers. Sandbox account lookup required a test loader stub. Initial stdin restart and PDF pipe attempts failed. Used file extraction and prior restart evidence. Isolated counters, receipts and retirements persist. Diff check passed.
- Drain writers and back up database and private volume together. Apply numbering, submission, PDF key and provenance migrations in order, generate matching Prisma Client and switch handlers and clients together. Pause writes through rollback, preserve additive data and volume and reconcile orphan files before resuming. Lost files require matched recovery. Container recreation, production volume permissions and host privacy remain unverified release gates.

### R06 History and Detail observations

Three non-blocking visual observations remain in the existing R06 scope. Download error feedback increases history row height. Action buttons wrap and become misaligned. PARATAXIS invoice numbers wrap across multiple lines.

### Deferred production release gates

Verify Docker container recreation with persistent PDF storage and production service-account read and write permissions on the private volume.

## R03.3C — Local migration and closeout

### Backup and deployment

- Verified feature/invoice-refinement with the existing uncommitted R03.2 and R03.3 work. No project Prisma engine holder or other database client was present at the write gate. Verified loopback local_database on loopback, public schema, 12 successful migrations and exactly one pending migration. Reviewed the SQL adding provenance and its key constraint.
- Fresh local backup at `private-backup`. The same folder contains baseline.json, storage.txt and checksums.csv. The configured private-invoices directory was absent and all three keys were null. There were no private files to archive. PostgreSQL custom dump, 139-line archive listing and full extraction to the null device exited successfully. SHA-256 checks passed before deployment and after smoke checks.
- Applied only `20261226030000_invoice_pdf_provenance` with `npx.cmd prisma migrate deploy`. Then `npx.cmd prisma generate` succeeded. Generated and source schemas matched ignoring whitespace. Prisma status and the completed migration ledger verified 13 of 13 current.

### Integrity and smoke evidence

The pre-deployment manifest matched again before deploy, immediately after migration and after smoke checks. The comparison included every existing field, billing snapshots, issuer and bank data, seven sections, 12 line items, 22 specification rows, both counters, zero retired numbers and zero submission receipts. Each existing row gained only the expected false reconstruction flag. All keys remain null. Storage stayed absent.

| Number | Total IDR | Revision |
|---|---:|---:|
| [local number] | 23,030,030 | 0 |
| [local number] | 70,358,974 | 0 |
| [invoice reference withheld] | 30,000,000 | 0 |

Loopback Next dev on port 3391 used PostgreSQL read-only transactions and an existing active admin session. Chrome loaded history and all three detail pages. Each displayed the legacy notice and generation option. Download GET returned 409 PDF_LEGACY. Anonymous history, detail, PDF and number preview each returned 401. TERANG previewed [local number] and PARATAXIS previewed [invoice reference withheld] for 2026-12-26. Counters stayed at 2 and 1. The smoke server was stopped.

### Owner acceptance and release

- [ ] Open history and all three details in both languages. Confirm numbers, billing data, totals, legacy status and the reconstruction warning. Cancel the prompt to preserve history.
- [ ] Check both provisional numbers without saving. Use disposable isolated invoices for any acceptance actions that publish or replace PDFs.
- [ ] Confirm production container recreation and service-account read/write permissions on the private mount before release. Pause writes, take matched database and file backups, apply approved migrations and start matching generated handlers. Keep writes paused for incompatible rollback and reconcile unreferenced files after interruptions.

Recommended commit boundaries for the preserved worktree

1. R03.2 submission migration, schema and request validation, create and edit handlers, revision checks, form and feedback changes and concurrency tests.
2. R03.3 private PDF key migration, storage helper, transactional save and deletion, authenticated download, deployment and ignore files, font tracing and storage tests.
3. DEC-11 provenance migration, generation handler, detail confirmation, history and detail feedback, legacy tests and decision, requirement and progress updates. Split shared Prisma, service and CMS files by hunk.

## R03.3B operational QC

- Read-only baseline on feature/invoice-refinement with existing changes. Local PostgreSQL public schema on 5432 returned 12 migrations and three invoices in local_database and 13 migrations and 24 invoices in local_database. Zero source test rows reference files before fixtures.
- PASS. Verified the approved project engine holder and stopped it after graceful close failed. npx.cmd prisma generate completed cleanly. Rechecked development read-only at 12 migrations and three invoices. Source test database has 13 migrations and 28 invoices including four disposable saves. The isolated writes consumed test numbers and submission receipts. Existing rows received no backfill.
- PASS. Dedicated Next dev process on loopback 3298, temporary application copy and private root under isolated-storage Verified resolved directory, database identity and empty reference baseline before fixtures. Live Chrome used CMS dispatcher POST and PUT, invoice detail and real download handlers. Both brands matched allocation previews and computed 2 × 3 × 125000 = 750000. Anonymous access returned 401. Editor GET and POST returned 403. Public and media probes returned 404.
- PASS. Simulated legacy state only on two newly owned rows. Checked Indonesian and English warnings, cancel and explicit confirmation, reconstruction label and browser download. Compared all invoice fields except publication metadata and all sequence rows before and after. An edit advanced revision to one, replaced the file and cleared provenance. Changing issuer tagline left bytes stable.
- PASS after frontend fix. Detail and history share a pending download button. The CMS checks HTTP status, PDF type and signature before saving. Existing Feedback labels explain in Indonesian and English that invoice data remains saved and the missing or corrupt PDF needs restoration from backup.
- Focused live Chrome retest used only the isolated restore database and its private directory. TERANG and PARATAXIS filenames and bytes matched the server response and stored checksums. Detail showed both fault messages in both languages. History showed the corrupt-file message. No failed download created a file. Two immediate clicks issued one request. Offline, expired session and editor denial showed feedback. Full invoice rows matched before and after, including keys and provenance. Fault injection left files missing or damaged until the QC harness restored the original bytes. All four hashes then matched. TypeScript and targeted ESLint passed. QC process stopped.
- PASS. Restarted the isolated web application against the same private directory. Four authenticated responses matched the stored SHA-256 values. Stopped the isolated application, checked zero other client connections, captured a manifest and made a coordinated custom-format PostgreSQL dump and private ZIP. Verified archive hashes, dump listing and full extraction, and compared extracted file hashes.
- PASS. Restored into new local terang_b3918_restore with separate isolated-storage Verified 13 migrations, 28 invoice reference and revision records, all three sequence rows and 21 receipts against the manifest. Four of four referenced files matched their checksums and authenticated responses, including one reconstructed copy. Rechecked matching file hashes after fault probes. QC web processes stopped. Retain the isolated fixture storage with the test references.
- UNVERIFIED deployment gates. Compose declares invoice-pdfs at /app/private-invoices and the image assigns ownership to node. Docker unavailable. Confirm container recreation, actual volume ownership, read/write permissions and private routing on the deployment host. These gates are separate from local migration approval.
- Isolated runbook. Verify effective test URL and dedicated empty private directory. Drain writes and active transactions. Snapshot the pre-upgrade database and volume together, apply approved migrations and start matching cleanly generated handlers. Keep writes paused during rollback to older handlers. Preserve the volume and both PDF columns.
- For restoration, stop all writers, record references, revisions, flags, sequences and receipts. Use pg_dump -Fc and archive the private root under the same backup identifier. Check pg_restore --list, extract the dump to a null sink, test storage archive extraction and verify both archive hashes. Restore with pg_restore --exit-on-error into a new empty database and extract into a separate private directory. Compare the recorded rows and SHA-256 of every referenced file and authenticated response. Quarantine unreferenced files only after checking committed keys with writers stopped. Crashes can leave staged files and mismatched backups can lose authoritative bytes.

## R03.3A — Explicit legacy generation (DEC-11 Option C)

An admin confirms generation on invoice detail. POST to the existing PDF route requires confirmation and the displayed revision. The transaction locks the invoice row, checks visibility, revision and null key, then loads the stored record with its ordered items. The existing PDF model reads stored amounts and available snapshot fields. Missing historical assets and current renderer defaults can affect appearance. A successful explicit edit publishes its own revision and resets reconstruction provenance.

The additive invoice_pdf_provenance migration adds Invoice.pdfReconstructed, default false. A check requires a key when true. The original nullable unique key migration stays intact. A key alone cannot distinguish a reconstruction. Null keys stay eligible. Both migrations were applied only to loopback local_database public, now 13 complete. Existing legacy invoices stay untouched until an admin acts. No automatic generation or version history.

### Storage review

- The admin role check covers both routes. The CMS dispatcher checks the session and mutation origin. Detail returns provenance without a path. Public, build and upload roots are excluded. The dedicated Compose mount must be writable only by the web service. Reads validate key syntax and link count, compare the open handle with the inspected file, then verify its SHA-256. Keep the parent directory under trusted control.
- Existing unique key SQL allows multiple nulls. Row locking serializes generation with other requests, edits and deletion. Publication also matches revision and prior reference. Exclusive staging, file sync, transaction-scoped lock and committed-reference lookup protect against rollback and lost acknowledgements. Previous files become disposable after commit. A crash or unavailable database can defer cleanup. Disk loss requires a matched restore. Windows skips directory sync.
- Keep writes drained during upgrades and rollback. Older handlers can leave mismatched bytes or stale reconstruction flags. Apply approved additive migrations, generate the matching client in a clean environment and switch all web instances together. Preserve both columns and the persistent volume. See [reconciliation](../README.md#private-invoice-pdfs).

### Focused evidence and R03.3B handoff

- scripts/invoice-legacy-pdf.test.ts used synthetic invoices in the guarded test database and temporary storage. Verified admin access, confirmation, preservation of the complete record and counters, byte identity, reconstruction provenance and reset after edit, duplicate requests, edit/delete races, failed render/write/transaction, cleanup, linked files and directory, traversal, and damaged or absent referenced bytes. Test creation and deletion consume test numbers and retain receipts.
- Headless Chrome with mocked CMS responses exercised Indonesian and English warning, pending lock, failure, retry and download transition. Confirm both languages through the real CMS dispatcher on staging.
- Local Windows Prisma generation encountered a loaded engine DLL. The existing engine matched the packaged checksum and generated client queries and writes exercised the new field. Require a clean generation during isolated deployment. The form has an existing synchronous state update lint finding in its numbering effect.
- On isolated staging, back up the pre-migration database and private directory with writes paused. Rehearse migration and startup, confirm legacy detail without generation, then reconstruct a fixture with an admin. Compare counters, snapshot, revision and SHA-256. Recreate the web container and repeat the download. Drain writes, take a matched database and volume backup, restore both into a separate isolated environment and verify every referenced checksum and reconstructed flag. Exercise a missing file and cleanup warning, reconcile with writes paused and verify access restrictions.

## R03.3 — Private final PDFs (DEC-02)

- PDF-STORE-01 and 04. Admin GET reads a private, checksum-verified file. Inline and attachment use the same bytes. Legacy rows return 409. Missing, inaccessible or damaged files return 503. Restore the matching backup for a broken reference.
- PDF-STORE-02 and 03. Render the saved transaction record with the existing PDFKit templates after allocation or revision claim. A successful submission replay returns its invoice without publishing again. The new key and invoice commit together. Failed writes roll back numbering, receipts and edits. Cleanup waits for the publishing lock and checks the committed reference after uncertain outcomes.
- PDF-STORE-05. Deletion returns the actual removed key. Cleanup follows commit, preserving the existing number retirement trigger and receipts. See [storage and reconciliation](../README.md#private-invoice-pdfs).
- Additive migration 20261226020000_invoice_pdf adds nullable unique Invoice.pdfKey. The initial isolated run reached 12 migrations. See R03.3C for the current local baseline.
- Focused scripts/invoice-storage.test.ts used isolated temporary directories and PostgreSQL. Covered both templates, byte equality, Settings and fresh process reads, auth, traversal, replay, stale and racing edits, render and storage errors, rollback after staging, delete rollback, cleanup failure, missing/corrupt and legacy states. Test saves consume isolated numbers and retain test receipts and retired numbers.
- DEC-11 Option C supersedes the earlier legacy proposal. See R03.3A above.
- Manual QC on isolated staging. Save both brands and compare numbers and totals with the PDFs. Compare download SHA-256 before and after changing issuer, bank and artwork and recreating the web container. Race two tabs, check the winning revision and retry the stale save. Test anonymous/editor access, legacy and missing-file messages, then delete a test invoice and confirm 404 and cleanup. Restore a matched backup pair and verify checksums.

| Phase | Status | Evidence |
|---|---|---|
| R00 Existing Implementation Audit | Completed | [Static audit](INVOICE_REFINEMENT_AUDIT.md) |
| R01 Original Invoice Comparison | Completed for planning | Completion supplied in R02 closeout. Original comparison files were not located in this documentation directory. |
| R02 Requirement & Decision Lock | Completed for planning | [Requirements](INVOICE_REQUIREMENTS.md), [DEC-01 through DEC-10](INVOICE_DECISIONS.md), [roadmap and acceptance criteria](INVOICE_ROADMAP.md) |
| R03.1 | Isolated checks and local migration verified | [DEC-01](INVOICE_REQUIREMENTS.md#dec-01--automatic-invoice-numbering) · see below |
| R03.2 | Approved | Final manual approval received. |
| R03.3 | Approved and closed | Owner manual acceptance passed 21/21 |
| R04.1 | Approved and closed | Owner acceptance passed 23/23 |
| R04.2 | Approved and completed | Included in combined 38/38 |
| R04.3 to R04.5 | Approved and completed | Combined R04.2 through R04.5 owner acceptance passed 38/38 |
| R05.1 to R05.4 including R05A.1 | Owner-approved and complete | 30/30 passed, 0 failures, 0 pending |
| R05.5 and R05.6 | Owner-approved at 24/25 with the required-field feedback exception | See [R05B execution](R05B_EXECUTION_REPORT.md). R06 through R08 remain pending. |
| R05C | Owner-approved and complete | 20/20 passed. R05 closed at 74/75 with one accepted exception and zero pending. |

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

- PostgreSQL 16.16, custom archive `private-backup`. Dump and archive listing succeeded. Restored into the newly created `local_database` with process-only connection overrides. Name verified before deployment and test writes. Source connections used read-only checks and backup.
- Only the retention migration was pending. Deployment succeeded on the copy, Prisma current (10 completed). Full invoice and sequence snapshots matched across restore and migration, including all three issuer/number pairs and both counters. Composite key and enabled BEFORE DELETE row trigger verified. All three original invoices opened via getInvoice.
- **31 passed, 0 failed, 0 outstanding integration cases** using a temporary Node harness with real PostgreSQL, Prisma services and route handlers. Six role checks covered anonymous/editor/admin on direct and CMS lookup with signed application sessions in Next request context. Seven allocation and compatibility cases covered repeated lookup, continuous and yearly scopes, forced FK rollback, six parallel creates, edit and override rejection. Six deletion/collision cases covered rollback, application DELETE, custom retirement, live and deleted collisions and prefix changes. Seven Settings checks covered unrelated updates, backward/forward changes, stale writes on both paths, four races and independent counters. Five additional checks covered yearly edit through PUT, Settings-first contention, editor denial, ambiguous compact prefixes and preservation of original records. Setup issues with the harness were resolved before the passing run.
- Isolated database retained with QC fixtures (22 invoices, four retired keys). Temporary test sessions revoked. No application or migration fixes. Browser QC remains pending. Use an isolated app process with DATABASE_URL scoped to the test database. Check lookup loading/error, read-only provisional number, saved number after edits, both templates and stale Settings across two tabs. Keep the original database unmigrated pending separate approval.

### R03.1C — Local development migration

- Verified feature/invoice-refinement, loopback PostgreSQL 16.16, local_database, no running TERANG instances or other target sessions. Prior archive readable. Fresh custom backup `private-backup` passed archive listing and full extraction to NUL.
- Only `20261226000000_invoice_number_retention` was pending. Its checksum matched the isolated deployment. Prisma migrate deploy succeeded locally, all 10 current. Verified the composite key and enabled BEFORE DELETE trigger.
- All three invoices remained readable. Full invoice and sequence snapshots matched before migration, after deployment and after lookups. TERANG [local number] and [local number], continuous counter 2. PARATAXIS [invoice reference withheld], 2026 counter 1.
- Before deployment the retention query failed with PostgreSQL 42P01 (missing relation). After deployment the authenticated CMS GET handler returned HTTP 200 for both Settings and Create query shapes on each template, [local number] and [invoice reference withheld]. No number consumed. Restart the local development server and confirm both screens in an admin browser session. No production or isolated database changes during this rollout.

### R03.1 — Final numbering polish

- [DEC-01 presentation](INVOICE_DECISIONS.md#dec-01--approved-terang-presentation) uses displayInvoiceNumber in the shared PDF model, Settings and history. Create, edit, detail, current preview and PDFKit use the model number. History receives the configured prefix to distinguish numeric prefix endings from the sequence.
- Isolated Edge component checks with controlled API responses passed for the bilingual initial prompt, zero initial lookups, loading, success, failure, rapid switching, stale responses, read-only values, Settings, history, detail, edit and preview. TypeScript no-emit and all 19 focused invoice math/model tests passed.
- Read-only local verification rendered three in-memory PDFs with PDFKit. Text calls contained [local number], [local number] and [invoice reference withheld]. Invoice records and counters matched before and after (TERANG 2, PARATAXIS 2026 1). No database writes or migration. Full live browser workflow remains outside these isolated checks.

### R03.1 — Create form default

New invoices now default to TERANG. The template key drives the selected card, issuer lookup, submitted issuer and preview. Resolving the issuer leaves the form pristine. The bilingual hint explains switching before save. The initial selection prompt above describes the earlier behavior.

Focused verification passed. Isolated Edge checks with controlled responses covered reversed issuer order, TERANG highlighting, one initial lookup, loading, read-only provisional number, preview, PARATAXIS switching, stale responses, failure and recovery, and locked edits for both templates without lookup. Two authenticated read-only local CMS lookups returned [local number] with unchanged invoice and sequence snapshots. TypeScript no-emit passed.

## Open dependencies

| Needed by | Evidence or decision still required |
|---|---|
| R03.2–R04 migration compatibility | Verify legacy snapshots, custom numbers, nullable dates, previous tax/discount totals, frequency and item structures before defining migration and edit behavior. Avoid silent recalculation or destructive field removal. |
| R03.3B historical PDFs | Verify explicit admin reconstruction with legacy fixtures and available media. Check the warning and stored provenance in both languages. |
| R03.3 database and file consistency | Verify private storage availability, permissions, failure recovery and cleanup. Demonstrate that a failed replacement leaves the prior data and PDF paired. |
| PARATAXIS artwork distribution | **Closed at R07.0.** The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. The owner accepted the current fonts and logo visually. Original licensed fonts and the official registered-mark wordmark are deferred improvements. |
| R05.5–R06.8 preview performance | Establish representative device, network and document sizes and agree latency targets. Measure rendering, stale responses and memory on desktop and mobile. |

R02 closed planning. See the [decision register](INVOICE_DECISIONS.md) for the approved outcomes.

## R03.2 ? Concurrent updates and duplicate submissions

Implemented on feature/invoice-refinement. Isolated PostgreSQL and browser checks passed. Development and production deployment pending.

- DATA-01. PUT requires the loaded revision. A conditional increment locks the parent before replacing children. Stale edits return 409 STALE_INVOICE and the form keeps its draft. A timestamp can repeat within one millisecond. Existing rows start at revision zero.
- DATA-02. POST requires a UUID submissionId per create form. Reuse it on retry. A transaction advisory lock serializes matching keys before allocation. A durable receipt binds the key to the admin, validated payload digest and invoice ID. Replay returns the current record. Changed input, another owner or deletion returns 409. Unique invoice numbers alone cannot identify retries. Receipts persist after deletion.
- DATA-03. Existing ReadCommitted transactions retain server totals, allocation, nested writes and retirement. The revision and receipt roll back with their respective writes.
- Applied 20261226010000_invoice_submission only to loopback local_database after checking migration status. Regenerate Prisma and deploy migration before enabling new clients and handlers together. Older clients lack required request fields.
- scripts/invoice-concurrency.test.ts via tsx on isolated PostgreSQL passed parallel and sequential retries, different payload and separate intent, sequence counts, forced FK and nested text failures, competing edits, stale rejection, coherent children and totals, immutable number and deleted replay. Direct route calls with application sessions checked anonymous/editor denial and admin replay/stale handling. Test runs advance isolated sequences and leave receipts and retired numbers. TypeScript passed. Browser and network checks completed in R03.2B.
- Manual QC on migrated copy only. Open one invoice in two tabs, save different lines and equipment in A then save B. Check 409, retained B fields and localized alert in each language. Reload and verify A and original number. Double-submit a create, drop its response after commit and retry in the same form. Confirm one invoice and one increment. Open a fresh form for a separate identical invoice. Reloading discards the in-memory key, so check history after an uncertain save before starting over.

## R03.2B - Failure feedback and isolated browser QC

- Create failures with uncertain outcomes now use the bilingual CMS alert. Retry unchanged in the mounted form and check invoice history before refreshing, reopening or creating another invoice. The key remains in memory only. Validation, access and conflict responses retain their labels.
- Sent Ctrl+C to the verified TERANG Next dev and Prisma Studio consoles. Prisma Client 6.19.3 regenerated successfully. Dedicated loopback app on port 3192 and QC harness verified current_database() = local_database, public, port 5432 and 11 completed migrations before fixtures. Temporary admin sessions removed. QC server stopped during R03.2C. No migrations run.
- Playwright with isolated Chrome and real PostgreSQL, 16 passed, 0 failed, 0 unverified. Four localized network/timeout checks (aborted requests and accelerated browser timeout), double submit, committed response loss (HTTP 201 and database read before discard), same-key retry, one invoice, one counter increment, fresh key and fresh number for the same digest. Two tabs verified first PUT 200, stale PUT 409, retained draft, bilingual conflict and persisted winner. [local number] kept EQUIPMENT / Line Winner, Beam Winner and Rp 345,000. Fresh create [local number]. Both fixtures remain on the copy.
- TypeScript and diff checks passed. Ready for separately approved R03.2C local migration with invoice writes paused and coordinated client/server refresh.

## R03.2C - Local migration PASS

- Reverified and terminated only QC parent 2696 and worker 16732. Both exited, port 3192 cleared and no other development sessions remained. Verified loopback local_database public. Fresh private-backup (68148 bytes) passed pg_restore listing and full extraction to NUL. Matching .json contains the baseline.
- Prisma migrate deploy applied only 20261226010000_invoice_submission. All 11 current. Required integer revision defaults to zero. Empty InvoiceSubmission has four required text columns and primary key on key.
- Full preexisting fields matched before and after deployment and after reads across 3 invoices, 7 sections, 12 items, 22 specs, zero retirements and both counters. [local number] 23030030, [local number] 70358974, [invoice reference withheld] 30000000. Generated client read history and all details at revision zero. TERANG 2 and PARATAXIS 2026 1 previewed [local number] and [invoice reference withheld] without advancing. Anonymous list, detail and preview returned 401.
- Restart matching app and refresh tabs. Manually confirm admin history, edit values and both previews without saving. Submission ID lasts only while mounted. Check history before reopening after uncertain saves.
- Production requires separate approval, verified backup, drained writes, migration and coordinated regenerated server and client rollout. For rollback pause writes, retain revision and receipts, reconcile uncertain saves and restore compatible handlers before resuming.

## R05A combined visual review (2026-12-27)

On feature/invoice-refinement after 7996913 and e5541a7, only references/ was untracked. Local Prisma status showed 16 current migrations. Reused R03 verification and R04 owner 38/38. In-memory PDFKit fixtures wrote only local review files. No invoice service, database writes or authoritative storage involved.

Inspected all pages of both originals in references/invoices at A4 scale (TERANG 594.96 x 841.92 pt, PARATAXIS 595.28 x 841.89 pt). Baseline TERANG already had the logo and three sheets but added a blue equipment header, wider first column, taller rows and a fixed signature anchor. PARATAXIS used full-page paper, an oversized outlined title, wider vertical gaps and a partial lime total. Ten fixture rows pushed payment to page two. Party details, prices, dates and equipment counts vary with fixture data.

- R05.1/2 checkpoint. Adjusted TERANG artwork bounds, headings, metadata, column widths, payment and signature alignment, grouped grid, closing line and footer. Three pages for one billing row and 21 equipment entries. Long case 17 pages with 85 rows and 105 equipment entries. Split description case four pages. Approved terms retained.
- R05.3/4 checkpoint. Inset paper, DOC / INV, compact billing, unified lime total, separate VAT rate and amount, measured payment and fixed artwork. Project slash shared with preview. Package and section amounts centered once in the first visible span, subtotal in summary. Item prices stay on first fragments. One page per regular mode with VAT on/off. Long package and section cases 13 pages each with one total, two section amounts in section mode. Item wrap case two pages.
- Original fonts missing as project assets. TERANG uses Creato Display regular/medium/bold/extra bold and italics, Akira Expanded SuperBold, Metropolis regular/italic/bold and Arial. PARATAXIS uses MADE Outer Sans thin/light/regular/medium and Outline Alt Bold, Stretch Pro Regular, Creato Display, Courier New and Arial Bold. Temporary fonts are DM Sans regular/bold, Syne regular, JetBrains Mono and PDF Helvetica variants. The later owner closeout below defers licensed originals and tracks artwork rights separately. Existing TERANG logo and signature available. No embedded fonts copied. Title widths, text density and wrapping differ. Fixed PARATAXIS artwork is the fallback when media is absent.
- 22 focused tests passed, targeted ESLint and TypeScript clean. Rendered all samples and visually sampled normal pages and stress boundaries. Fixture values were set directly for visual inspection. R04 math checks cover gross-up. Review folder local-review-directory contains beforeT, beforeP, T, Tlong, Twrap, P, Pitem, Psec, Pitemvat, Psecvat, Plong, Pseclong and Pitemwrap PDFs, numbered PNGs and compare-T-1 through 3 and compare-P-1 PNGs (original, baseline, refined). Isolated harness in tools/run.ts uses the original .qc working path.

## R05A.1 consolidated final visual refinement

**APPROVED and complete.** The owner accepted both downloaded PDFs, including the corrected PARATAXIS logo size and current substitute fonts. No further visual refinements requested for R05A. DM Sans regular/bold, Syne and Helvetica variants approximate the originals listed above. The outlined title, brand headings, line wraps and text density still differ. No original font programs copied or new typefaces obtained. Font roles and sizes live in the template renderer. Approval to distribute the existing PARATAXIS logo and tagline crops remains separate.

### Visual changes

- TERANG invoice. Compact heading, left labels and right values, bracketed dates, bold optional due date, existing number formatter. Strengthened company, PIC, address and telephone text, regular owner name, wrapped mail links, blue header with white dividers, tighter descriptions and centered measured cells. Measured payment clearance and aligned trimmed automatic signature, date and name.
- TERANG continuation sheets. Headerless grouped equipment grid throughout, stronger group borders, finer row rules, centered group labels and compact closing text. Existing ten clauses retained with measured indentation, heading and paragraph spacing. Applied reference emphasis including partial clauses 4, 6 and 7.1. Last clause ends near y747 before the y789 rule. Footer date and page number enlarged and inset.
- PARATAXIS. Matched visible logo and outline left edges, regular right metadata, compact document code, measured light party panel and stronger headings. UNIT PRICE stays visible for item, section and package. Empty unit prices in merged modes. Uniform merged background through section headings, one amount per package or section on its first visible page, plus normal recap. Sampled source vector fills directly. Header RGB 200/253/49 and total 199/255/0. Wider, taller total, bolder summary, comma VAT label shared with HTML, compact payment, due date and contact rows, centered fixed tagline and clearer website. Shared project slash retained. New PARATAXIS invoices remain unsigned.

### Configured logo diagnosis and authenticated evidence

Read-only comparison of the local configured PARATAXIS issuer media with the downloaded [invoice reference withheld] showed identical decoded RGBA pixels including the soft mask. The 409 x 99 PNG has a 353 x 33 visible mark at offset 24,33. The old fixed 256 x 28 pt fit used the entire canvas, yielding a 115.68 x 28 pt image and about 100 pt of actual logo. The direct sample used the tightly cropped template fallback. Creation resolves the issuer logoMediaId through Media.url and readUpload in invoice-pdf-storage.ts. The issued snapshot has legacy 230 x 44 sizes and no logo media ID. The renderer ignores those dimensions. New saves normalize the selected buffer with Sharp and fit it proportionally. Fallback only when the logo is absent. The configured PNG lacks the original registered mark. Exact reproduction requires an authorized matching transparent wordmark with the registered mark selected in issuer media. The bundled crop includes that mark. No issuer setting was changed in development.

Authenticated admin login to the isolated Next app, POST /api/v1/admin/invoices (201) then two GET downloads (200) for each of four invoices. Each pair equaled the corresponding private stored file byte for byte. Disposable loopback PostgreSQL, isolated uploads and private PDF directory isolated-storage Temporary test database and app removed by the isolated harness. No existing invoice writes or PDF regeneration. Earlier fixture setup runs corrected missing bank, invalid upload filename and the harness file extension before the final pass.

| CMS download | Evidence |
|---|---|
| local comparison artifact | Actual issuer PNG, 230 x 44. Logo x36 y48.03, 256 x 23.93 pt |
| local comparison artifact | Same PNG, 50 x 16 issuer dimensions. Identical bounds and decoded image digest to selected. Both new invoices had null size overrides |
| local comparison artifact | No logo media, different image digest. Logo x36 y48.11, 256 x 23.77 pt |
| local comparison artifact | Three pages, automatic signature, optional due date omitted |

### Focused verification and files

23/23 invoice model and math cases, TypeScript no emit, scoped ESLint and git diff --check passed. All 16 final PDFs rasterized and checked for empty pages and out-of-page words. Inspected normal layouts, comparisons and stress boundaries visually. TERANG standard three pages, wrapped description four, 85 billing and 105 equipment rows 18 pages including three equipment sheets. Long PARATAXIS modes 13 pages each, one final total each. Two section amounts for two sections. Package once in table and once in recap. CMS package Rp30.000.000 at 2,5% gives Rp769.231 and IDR30.769.231. Pricing, gross-up, VAT persistence, historical handling, downloads and previous documents retain R03/R04 behavior.

Review root **local-review-directory** (ignored). PDF stems T, Tlong, Twrap, P, Psingle, Pitem, Pitemvat, Psec, Psecvat, Plong, Pitemlong, Pseclong and the four cms- cases above. Each page is also exported as <stem>-<one-based page>.png. local comparison artifact, local comparison artifact, local comparison artifact and local comparison artifact show original, R05A and R05A.1 left to right. local comparison artifact shows original, owner download, selected, legacy and fallback vertically. local comparison artifact shows selected and fallback downloads side by side. Direct fixture values and customer details vary from the originals. CMS verification used the authenticated API, including authoritative download, without browser UI automation.

Consolidated scope: lib/server/invoice-pdf.ts, lib/server/invoice-pdf-model.ts, components/cms/invoice-preview.tsx, scripts/invoice-pdf-model.test.mjs, package.json and package-lock.json (declare already installed Sharp), docs/INVOICE_PROGRESS.md and docs/INVOICE_ROADMAP.md. Existing R05A public/assets/invoice/parataxis/logo.png and footer.png were held locally until the owner authorized repository inclusion and deployment at R07.0. References and QC stay local. Later work is recorded in the owner closeouts.

### R05A owner closeout

R05.1, R05.2, R05.3, R05.4 and consolidated revision R05A.1 are owner-approved and complete. **30/30 PASS, 0 failures, 0 pending checks.**

| Owner review | Passed |
|---|---:|
| TERANG page 1 | 6/6 |
| TERANG page 2 | 4/4 |
| TERANG page 3 and pagination | 5/5 |
| PARATAXIS visual layout | 9/9 |
| PARATAXIS pricing and pagination | 6/6 |

The owner accepted the visible logo size after trimming the configured PNG's padding and fitting the visible artwork proportionally. The CMS verification and stored-byte comparisons above remain the verification record. Licensed original fonts and the official registered-mark artwork are deferred improvements.

The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. The renderer reads `public/assets/invoice/parataxis/logo.png` when issuer logo media is absent and `public/assets/invoice/parataxis/footer.png` when supported footer media is absent. A checkout missing either required fallback can fail PDF creation.

## R05B actual PDF preview and targeted verification (2026-12-27)

**Owner-approved at 24/25 with the required-field feedback exception.** R05.5 and targeted R05.6 implementation and automated verification passed locally. The form sends the save payload after 900 ms of inactivity. Admin preview renders PDFKit bytes in memory. Detail displays the checked private file, with explicit generation for legacy records. PDF.js displays one page at a time with responsive fit, scrolling, zoom and enlarged view.

Four isolated create cases matched all seven downloaded pages at equal scale. A saved edit fixture also matched. Preview checks preserved invoice, sequence, submission, retired-number and private directory snapshots. Chrome checks covered rapid changes, error recovery, mobile sizing and multipage controls. TypeScript, targeted lint, 23 unit tests and one production build passed. See the [execution report and owner checklist](R05B_EXECUTION_REPORT.md) for evidence, limitations and release gates.

R05B owner review is closed. R05A visual acceptance stands. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.


## R05C bounded owner amendment

R05A passed 30/30. R05B accepted at 24/25 with an exception for scroll and highlight without explicit validation text. TERANG supersedes hidden notes with optional numbered Invoice.notes entries and adds a blue billing summary and content-aware spacing. Retain actual PDF preview. R05C targeted verification complete. Owner acceptance passed 20/20. Mobile collapse removal and section deletion passed R06 owner acceptance. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.


### R05C verification closeout

Owner-approved at 20/20. The owner invoice was unavailable. A five-row synthetic PDF using reconstructed prior spacing (325 and 402 pt minimums and 184 pt payment allowance) placed payment on page 2, specification on 3 and terms on 4. The comparison isolates layout and is not an archived original. Content-relative placement and 18 pt plus 130 pt and wrapped-line allowance keep payment and signature on page 1, specification on 2 and terms on 3. Three rows with all defaults also fit. A long customer address took four pages. A 999-character list reached entry 100 on page 3 of five. Long billing, wrapped notes and 90 equipment lines took eight pages with specification on 6?7 and complete terms on 8. PDF.js found one summary per current TERANG output. Inspected rendered pages including bank, signature, equipment, terms and PARATAXIS website. PARATAXIS item pricing, 2.5% VAT and free-text notes rendered.

Chrome component harness with stubbed CMS context and fixture PDF responses exercised the editor, ordering, reset, count warning, toggle retention, debounced requests and canvas. Separately, isolated loopback PostgreSQL and private storage exercised actual draft, create, update and checksum-verified reads. Extracted pages matched for preview and stored files on create and update. Preview preserved invoice and sequence snapshots and storage listings. Five earlier fixture PDFs remained byte-identical. Null, ordered edits, whitespace and the 1000/1001 boundary passed. PDF model tests 12/12, TypeScript, scoped ESLint and diff whitespace checks passed. Review PDFs are local synthetic fixtures. Owner approval recorded. R07 regression, client sign-off and deployment readiness remain open.

## R06.1 - Workspace implementation

Chrome fixture checks used the real CMS invoice form and PDF.js with intercepted API requests and a local R05 three-page PDF. At 1440 x 900 the editor and preview measured 814 and 590 px. The action row ended at y=779. Review validation returned to the customer input and the billing description. Checked free navigation, draft retention, discard prompt, Review and create payloads for both templates. Edit fixtures at 1366 x 800 retained revision 7 and disabled historical billing. Preview requests reflected updated event and line text.

At 360 x 800 page width remained 360 px and the editor used 322 px without horizontal overflow. Content ended above the action bar. Preview zoom, fit width and page two worked. Returning restored the billing section. The fixture exercised client requests only. Live persistence and dynamic PDF output were outside this check. Focused invoice tests passed 23/23. Consolidated owner acceptance subsequently passed. Release gates remain outstanding.
## R06.1 integrity checkpoint and R06.2

Recovery copy verified outside Git. Authenticated preview, create, replay and edit passed on fresh PostgreSQL local_database and separate storage. Rejected historical billing mutation preserved bytes. See R06_EXECUTION_REPORT.md for provenance limits.

R06.2 implemented decimal text controls and same-section unit inheritance. Chrome fixture accepted 2,50 x 1.25 x Rp1,000 as Rp3,125. Next row retained Set with quantity and frequency 1, blank description and zero price. Existing guarded issuer/date effect passed targeted lint. Group inheritance follows in R06.3.
R06.3 implemented section controls for both templates, populated deletion confirmation and ordered equipment categories mapped to the existing specs array. Chrome fixture verified section count 2 to 1, confirmation before populated deletion, category and item movement, collapse/reopen, new name focus, Box inheritance and payload order Audio/Speaker, Rig/Stand, Rig/Truss.
R06.4 verified in Chrome fixture. The five approved entries start hidden. Edits survived disabling and re-enabling. Cancel kept edits, confirmation restored defaults, addition/reordering and removal produced five saved lines. 1,001 characters returned to the billing count with focus.

## R06.5 and consolidated verification

R06.5 complete and owner-approved. The history action column now spans both mobile columns in either locale. Detail, PDF controls, template settings and editor controls fit the narrow layout. Chrome at 375 and 1440 px showed no page overflow on the fixture history, detail or settings. Both templates created and edited through authenticated handlers. Private PDF GET returned 200. Both templates matched extracted preview and original saved text page by page. TypeScript, focused lint, diff whitespace checks and 23 focused unit cases passed. See R06_EXECUTION_REPORT.md for acceptance results and limitations. R07 and R08 remain pending.

## R07 LOCAL REGRESSION READY — DEPLOYMENT GATES PENDING

Both template workflows, PDF comparison, historical guard, local paired restore, full regression, lint and TypeScript passed. Docker startup and persistence, server checks and owner approval remain pending. [R07 report](R07_EXECUTION_REPORT.md). R08 remains unopened.

## R07-FQC - Owner refinement pending acceptance

Hybrid Professional changes and isolated targeted results are recorded in the [FQC execution report](R07_FQC_EXECUTION_REPORT.md). Owner QC, final consolidated regression and build, deployment verification and approval remain pending. R08 remains unopened.

## R07 final planned owner refinement

Implemented FQC-10 through FQC-24 over the accepted local worktree. The production browser checks used disposable databases, private storage and synthetic media. See [final QC evidence](R07_FQC_EXECUTION_REPORT.md#final-refinement) for timings, coverage and remaining gates. Owner acceptance and release approval remain pending.


## R07 final acceptance record

Owner result: 5/6 PASS, 0 FAIL, 1 PENDING. TERANG creation, PARATAXIS creation, editing and history, settings, and consistency/validation/login passed. The last scenario produced refinement findings. Physical mobile testing is pending. The separate six-correction batch follows in [the FQC execution report](R07_FQC_EXECUTION_REPORT.md#owner-corrections). Browser widths are emulated. Deployment verification remains pending.
