# R07 execution report

**LOCAL REGRESSION READY — DEPLOYMENT GATES PENDING**

Release and owner approval pending. Local C01-C06 and C08 passed for the representative scope. C07 container execution remains blocked. No open Critical or High finding in executed cases. Deployment requires container and server evidence. See the targeted continuation for final results and the consolidated owner checklist.

## Initial R07 snapshot

The following records the original run through R07.5. The continuation below supersedes its status, backlog and acceptance list.

Clean tracked start at 29c9f72 over a87e743. Twelve review files excluded. Exact pre-encoding equivalence remains unknown. Tests below use synthetic data in random loopback databases, temporary apps, isolated uploads and private PDF paths. No deployment.

## R07.1 — Partial

| Area | Current evidence |
|---|---|
| Math and PDF models | 23/23 passed including fractional arithmetic, numbering formats and gross-up. |
| TERANG and PARATAXIS | Isolated Next HTTP admin preview, create, repeated download, PUT with stable number and changed bytes, delete back to initial count passed for both. Synthetic 1.5 x 2 x 10,000 item. TERANG included equipment and notes. |
| Pricing | PARATAXIS default package without price returned 422. Explicit ITEM, PACKAGE and SECTION previews with 250 bps passed. Initial test omitted mode with item price and failed as designed. |
| Preview safety | Invoice count and private directory unchanged across item preview. Counter, receipt, text, geometry and raster parity still open. |
| Pending current checks | History filters, pagination, settings writes, retired numbers, concurrent allocation, event ranges, grouped ordering/reset, VAT boundaries and merged amounts. Normal and stress visual pagination, payment, signature, specs and terms require rerun. |
| Browser | Desktop/mobile navigation, sticky actions, numeric input, validation, dialogs, dirty form, overflow, debounce, stale response retention, zoom, page, fit and enlarge controls unexecuted. Physical keyboard and navigation previously owner-verified. |

Historical only — R04 38/38, R05 74/75 with accepted missing explicit validation text, R06 50/50. See R05B and R06 execution reports.

## R07.2 — Partial

- Both admin sessions exercised repeated POST with same submission ID (201, same id and exactly one new row). Stale repeat PUT returned 409 and preserved winner bytes. Anonymous preview and download returned 401.
- Both downloads matched the private file exactly. Repeated bytes identical. Replacing only the synthetic file with invalid bytes produced an error response. Restored before edit. Source review found strict key grammar, resolved directory exclusions, regular file and open handle checks, SHA-256 verification and commit-aware cleanup.
- Source review of invoice and issuer handlers found server admin checks. Legacy line comparison and revision checks present. Further runtime results below. No confirmed financial or role violation in these tests.

Additional isolated production run using standalone server.js, copied public and static trees, random loopback port and synthetic editor passed both lifecycle cases. Editor list, settings, preview, PDF and reconstruction returned 403. Direct /private-invoices/<key>.pdf returned 404. Moving the fixture file caused download failure. Clearing the synthetic reference caused GET failure, confirmed POST with current revision succeeded and marked reconstruction. Pending historical adjustment mutation, rollback under storage faults, concurrency and paired recovery.

## R07.3 — Partial

- npm ci offline dry run succeeded. Auth hash smoke, TypeScript noEmit, Prisma validation and disposable migration deploy plus seed passed. Content, authentication, API consistency and seed regressions passed. Full runner evidence below. Lint failed in local QA tools (R05A/tools/run.ts:12 and R05A1/run.ts:14 explicit any, isolated.mjs unused import warning). Git diff whitespace clean at preparation.
- Clean temporary checkout, copied installed modules, unreachable placeholder database. npm run build exited zero. PDF.js and worker emitted. Standalone served authenticated PDFs with copied public artwork. Turbopack reported whole project tracing at invoice-pdf-storage.ts realpath(directory). Observed app, docs, scripts and build.log in standalone. Treat as release packaging risk because Docker context excludes default private-invoices but allows alternate local directories and review files.
- Docker CLI unavailable (command not recognized). Dockerfile runs standalone as node, creates node-owned private directory and copies public/static. Compose mounts invoice-pdfs at /app/private-invoices and uses postgres:16-alpine. Web waits for database health only. Runner lacks migration tooling. pg_dump and pg_restore absent from PATH. Container checks and restore rehearsal pending.

Full npm run test:regression **failed**. Content, auth and media passed. Invoice schema checks passed, then scripts/invoice-regression.mjs issuerChecks expected 201 creating a third issuer. Actual 403 FIXED_ISSUERS matches approved two-template contract. API and seed suites skipped by fail-fast runner passed independently. No assertion weakened. Concurrency script with fixed database name excluded to avoid existing data.

## R07.4 — Packaging fix verified

**R07-H1 High** — Build with standalone output and inspect top level. Dynamic directory resolution in lib/server/invoice-pdf-storage.ts made Turbopack include unrelated workspace files. Annotated the runtime argument with turbopackIgnore per compiler diagnostic. Excluded .r05c and references/invoices from Docker context in .dockerignore. Real path safety checks still execute.

Second production build exit 0, no dynamic trace warning. Separate workspace lockfile discovery warning in temporary checkout. Standalone top level limited to .next, assets, node_modules, public, package.json and server.js. Repeated both production workflows successfully including fonts and artwork rendering. PDF.js module/worker HTTP 200. Browser execution pending.

Added temporary fault and concurrency probes against rebuilt server for both templates. Substituting a file for the private root rejected create with unchanged count and sequence. Restoring directory and retrying concurrently returned one ID and one increment. After deletion two concurrent fresh IDs gave distinct numbers different from retired number, counter +3 overall. Temporary fixture databases removed by harness. These ad hoc probes supplement the failing repository suite.

**R07-M1 Medium** — npm run test:regression fails at obsolete issuer creation and contains superseded draft lifecycle cases. Replace affected fixture workflow with fixed issuers and current submission/revision cases before relying on this gate. Broad historical test replacement deferred. **R07-L1 Low** — local QA lint debt above. No Critical issue observed. H1 resolved locally. Container-specific verification outstanding.

## R07.5 — PARTIAL, release held

No known remaining Critical or High product defect from executed checks. No incorrect financial results, unintended duplicate records or unauthorized reads observed in covered cases. Coverage gaps preclude clearance. Current mobile and desktop UI, PDF stress and preview comparisons, historical financial edit fixtures, paired restore, production browser and Docker checks remain open. No physical device session this round. Owner acceptance pending. R08 unopened.

### Deployment and rollback checklist

- [ ] Build from reviewed clean sources. Inspect standalone contents before distribution. Replace Compose sample database credentials and default port bindings. Set DATABASE_URL, unique AUTH_SECRET and REVALIDATE_SECRET, HTTPS SITE_URL, MEDIA_DIR and INVOICE_PDF_DIR. Configure MEDIA_BASE_URL, MEDIA_MAX_BYTES and RESEND_API_KEY / MAIL_FROM as applicable. Use SEED_ADMIN_* only for authorized initialization.
- [ ] Drain writers including cleanup jobs. Keep writes stopped across pg_dump -Fc, private volume snapshot and media snapshot. Store encrypted together with migration level, image digest and access-controlled SHA-256 manifest. Verify each non-null pdfKey maps to one regular file whose digest matches key suffix. Preserve null references.
- [ ] Rehearse in separate network with fresh database and volumes. Restore dump with pg_restore --exit-on-error, restore matching trees, compare counts, IDs, revisions, keys, reconstruction flags and hashes. Verify authenticated bytes for both issuers before reopening writes. Roll back with compatible previous image or restore the entire paired checkpoint after reconciling newer writes.
- [ ] On Docker host use an isolated Compose project and override both published port lists with free loopback bindings. Use fresh volumes. Start db only, wait healthy. Build deps target with Prisma CLI, run npm run db:deploy on isolated network against test DB, check migrate status, initialize disposable admin and bank settings. Repeat migration-before-web order for authorized release.
- [ ] Start web, verify node user and writable /app/private-invoices outside media/public, confirm volume mount, create synthetic invoices, compare stored and downloaded hashes. Recreate only disposable web with compose up -d --no-deps --force-recreate web. Verify same bytes, editor and anonymous denials, static 404, fonts, artwork and worker in browser. Repeat backup rehearsal before deployment.

## Targeted continuation — 28 December 2026

These results supersede the initial open items where explicitly tested. The earlier production tracing fix remains in place. Reused the second standalone build because the continuation changes tests, lint boundaries and documentation only.

### C01 and C02 — resolved locally

- The fixed template requirements and issuer routes restrict templates to TERANG and PARATAXIS. GET orders those two keys. POST requires admin then rejects additions. The previous suite expected arbitrary issuers, additional bank accounts, customer masters and draft issuance. Updated scripts/invoice-regression.mjs to verify 403 FIXED_ISSUERS with unchanged row count, exact template keys, editor denial, persisted allowed contact settings, fixed account, retired customer API, inline customer, both lifecycles, receipt replay, stale revision, private downloads and deletion. Preserved schema and media checks. Targeted run passed. API unchanged.
- The two run.ts files are untracked R05A and R05A1 evidence under Git-ignored qa-screenshots. ESLint now excludes this same local evidence tree. Rules unchanged. No evidence edited.

### C04 — local rendered comparisons passed

Synthetic Studio Test, Fixture bank, 28 Dec 2026. Temporary server-side PDF test against authenticated preview immediately before save with no intervening allocation. PyMuPDF from existing QA tools compared page counts, extracted text, word boundaries and default raster samples. All 22 corresponding pages matched exactly, including provisional numbers. Words remained inside page bounds. Compared current output to approved R05/R06 layout behavior. No archived client raster comparison.

| Case | Pages each | Total IDR |
|---|---:|---:|
| TERANG item, notes, 2 specs | 3 | 60,000 |
| TERANG 72 lines, 90 specs | 11 | 1,440,000 |
| PARATAXIS item with VAT | 1 | 61,538 |
| PARATAXIS package without VAT | 1 | 60,000 |
| PARATAXIS per section with VAT | 1 | 61,538 |
| PARATAXIS 72 lines with VAT | 5 | 1,476,923 |

Inspected rendered contact sheet including first, last and selected continuation pages. Blue billing, note, payment and signature, specification grid and final terms visible. PARATAXIS masthead and lower artwork, item prices, shared amounts and highlighted total visible. Stress used four groups of 18 wrapped descriptions and repeated address text. Synthetic fields and thumbnail inspection limit small-print conclusions. Production original assets and reference documents untouched.

### C05 — historical fixture passed

Seeded synthetic PARATAXIS with a nonzero legacy discount and no active VAT. GET returned the original stored bytes. Changing line price returned 422 with identical PDF afterward. Project-only PUT retained discount and total. Cleared only the fixture reference. GET failed leaving key null. Confirmed admin POST with revision set reconstruction flag and subsequent reads matched. Earlier editor 403 retained as evidence. This exercises adjusted legacy data, not every historical schema permutation.

### C06 — local paired restore passed

Found pg_dump.exe and pg_restore.exe using PostgreSQL pg_config BINDIR outside PATH. Stopped disposable standalone writer after six saves including reconstructed fixture. Dumped custom archive and copied private storage while quiescent. Restored into separate random database and new directory. Compared ordered IDs, numbers, totals, revisions, PDF keys and reconstruction flags. Verified all six restored file hashes against key suffixes, original bytes and authenticated HTTP downloads from restarted standalone using restored environment. Disposable databases removed. No live concurrent backup claimed. For real use drain all writers and jobs throughout capture, protect archive and matching tree as one generation, verify manifest before releasing lock. A transaction snapshot alone cannot prevent replacement or deletion of files.

### C03 — standalone browser evidence

Playwright using installed Chrome against the existing production artifact, actual CMS session cookies and localhost SITE_URL. Separate synthetic accounts and migrated databases. An initial CSRF failure came from the harness pointing SITE_URL at the webhook listener. Matching SITE_URL to the browser origin permitted real login. No security guard changes.

- Desktop 1366 × 860 TERANG. Empty Review submission directed to information. Dirty Cancel showed discard dialog, Escape returned to work. Set quantity 2, unit Unit, next item inherited Unit. Review displayed IDR 40,000 for 2 × 10,000 and 1 × 20,000. Enabled and edited Keterangan. Added category and two equipment entries. Preview POST 200, canvas about 409 × 578 CSS pixels, zoom, fit, page 2 of 3, expand and collapse exercised. Save returned 201. Detail PDF browser download completed. Edit returned 200 and changed project found in DB.
- Mobile 390 × 844 PARATAXIS. Switched price from package to item, entered two lines, inherited unit, navigated review, switched form to actual PDF canvas (about 324 × 458) and back, zoomed and fitted. Save 201 and detail edit 200, database confirmed changed project. Both widths opened history and settings after editing. No positive document width excess on sampled screens. Physical keyboard behavior relies on R06 owner evidence. Only viewport emulation here.

### C07 — blocked on container engine

Use a unique project name and private scratch directory. Run commands on authorized Docker host only. Prepare a separate Compose copy replacing existing port mappings with unused loopback bindings, disabling automatic restart and removing any external volume names. Verify resolved paths and ports privately. Use temporary secrets supplied by protected environment. Do not use real DB URLs, external networks or shared volumes.

1. Build web and dependencies using Dockerfile, verify standalone server.js, .next/static PDF.js module and worker, assets/fonts/invoice, public/assets/invoice and absence of .env, source trees, QA and reference PDFs. Inspect image history for secret leakage.
2. Start healthy db alone. Run the dependencies image on the new network with disposable DATABASE_URL and npm run db:deploy, then npx --no-install prisma migrate status. Initialize fixture accounts via builder with synthetic settings. Start web. Check health and logs without secrets.
3. Inspect web mounts and run id as default node. Verify /app/private-invoices equals INVOICE_PDF_DIR, writable and separate from /app/uploads and public. Check actual new file ownership and restrictive modes. Save and download both fixtures, record digests privately. Require public static and upload paths to deny content plus anonymous and editor API denial. Recreate only web with unchanged volume and compare downloads.
4. Stop test writers and drain transactions. From POSIX shell with umask 077, unique scratch directory and isolated service names, run the following. Here dc means docker compose -p UNIQUE -f ISOLATED_FILE. Use a second isolated project rc with separate ports and empty volumes. Precreate restore DB via fresh postgres service initialization. Use matching PG major version.

~~~sh
dc stop web
dc exec -T db sh -ec 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > db.dump
dc run --rm -T --no-deps --entrypoint tar web -C /app/private-invoices -cf - . > pdf.tar
sha256sum db.dump pdf.tar > paired.sha256
sha256sum -c paired.sha256
rc up -d --wait db
rc exec -T db sh -ec 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction' < db.dump
rc run --rm -T --no-deps --entrypoint tar web -C /app/private-invoices -xf - < pdf.tar
rc up -d web
~~~

Require successful exit of each step before continuing. For custom media include a matching upload snapshot. Repeat C06 comparisons with fresh login against rc including reconstruction provenance, file digest, authorized downloads and write after restore. Check rollback image compatibility and complete paired restore before sign-off.

Additional C03 route and layout results. Desktop sidebar navigation reached content, services, projects, gallery, clients, media, invoices, SEO, settings, users and account from CMS home. Mobile drawer exposed the invoice route. The first drawer probe incorrectly assumed a dialog wrapper. The visible link worked with the actual structure. Input 1,5 normalized to 1.5. After three added lines and scrolling to the last, the sticky action bottom equaled the viewport bottom at 844 px. Submitting incomplete rows from Review returned to billing. No horizontal document overflow. Navigation was sampled across the CMS. No edits made to unrelated CMS modules.

### C08 — release-candidate checks

- One full npm run test:regression exited 0 across content, auth, media, invoice, API consistency and seed. No invoice bypass. The previous M1 failure is closed. Separate TypeScript noEmit with incremental disabled exited 0. Earlier 23 invoice unit checks, math, standalone build and tracing evidence retained. The existing R07-H1 fix predates this continuation.
- Earlier fixed issuer, removed customer and single bank restrictions explain the obsolete fixtures. No migration, package, production bundle or commercial change in C01–C08. One-off browser, historical and restore probes used the disposable harness and were removed. Invoice suite changes remain reproducible via npm run test:regression:invoice.
- Test deltas complement the R07.1–R07.5 snapshot above. Timeouts during browser harness setup and missing equipment-row click were corrected using the real form. PARATAXIS rejects null unitPrice on unpriced lines. Omitting this optional property passed. Initial probes did not establish product defects.

### Consolidated owner checklist — pending

- [ ] Spot-check one TERANG invoice with fractional frequency, two equipment entries and Keterangan. Check payment, notes, terms and saved/downloaded total.
- [ ] Confirm a PARATAXIS grouped price and VAT gross-up with a known amount. Check mobile switching and a history edit.
- [ ] Confirm only two templates, issuer settings access, stale-tab rejection, stored historical bytes and adjustment protection. Review the reconstruction label before explicit confirmation.
- [ ] Witness private volume persistence, deployment-specific access boundaries and matched restore on authorized infrastructure. Record final owner decision separately.

### Proposed commit boundaries

1. Existing private path tracing and Docker exclusions together.
2. Current fixed-template regression contract in scripts/invoice-regression.mjs.
3. QA evidence directory handling in eslint.config.mjs.
4. R07 execution report, progress and roadmap together.

Owner approval remains pending. No staging, Git publication, client deployment or R08 activity.

## Final refinement handoff

The earlier local regression result describes the preceding candidate. Use [the FQC-10 through FQC-24 report](R07_FQC_EXECUTION_REPORT.md#final-refinement) for the current state. Its six scenarios replace previous owner checklists. A post-acceptance regression and build plus the outstanding environment and paired recovery gates remain required. No deployment approval has been recorded.


## Owner corrections and native process result

The owner recorded 5/6 PASS, 0 FAIL and 1 PENDING (physical mobile). See the [six-correction evidence](R07_FQC_EXECUTION_REPORT.md#owner-corrections). Deployment and recovery gates remain open.

The prior redirected Windows PowerShell regression wrapper reported 1. The saved transcript reaches the six suite headers, final seed assertions and fixture cleanup, contains the Node module-type warning marked NativeCommandError and contains no child-failure sentinel. The runner waits for each child with inherited stdio and stops at the first nonzero close code. The saved isolated native seed repeat returned 0. A targeted reproduction under Windows PowerShell 5.1 used npm.cmd with the same redirected output and an isolated package containing just the seed-config import under Node type stripping. The warning recurred. Immediately after redirection, PowerShell reported false for $? while $LASTEXITCODE was 0. A redirect through Out-File over the same module import yielded the same split. This identifies the wrapper failure as native stderr handling, not a failing suite. The historical wrapper value is preserved. Its original numeric native code was not recorded separately. Capture $LASTEXITCODE immediately after the command before further processing the log. Retain stderr and report any native nonzero exit. No full suite rerun was needed.
