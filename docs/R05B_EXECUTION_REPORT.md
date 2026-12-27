# R05B execution report

**Owner-approved at 24/25 with the required-field feedback exception · 2026-12-27 · R05.5 and targeted R05.6**

At the time of this run owner acceptance was pending. The owner subsequently accepted R05B at 24/25 with the validation-feedback exception. R05A and R05A.1 retain the owner’s 30/30 visual approval. The comparison here used matched drafts and downloads. Original-design review remains documented in the [R05A closeout](INVOICE_PROGRESS.md#r05a-owner-closeout).

## Implementation

- The create and edit forms serialize the same payload used for saving. The CMS forwards POST `/api/cms/admin/invoices/preview` to the admin-only handler at `/api/v1/admin/invoices/preview`. It validates the invoice schema plus an optional edit ID and returns private, uncached PDF bytes.
- The server reads the issuer, account and next available number in a consistent PostgreSQL snapshot. Creation alone claims the final number. Another successful creation can change that number before save. Edits use the assigned number, saved snapshot and the same legacy billing guard as update.
- The renderer shares the prepared lines and totals, document model, media loader and PDFKit implementation with publication. The preview path ends at the memory buffer. File publication, submission receipts and numbering writes belong to save. There are no schema or migration changes.
- Saved detail reads the authenticated stored PDF endpoint. Storage checks the file reference and checksum before serving it. Reconstructed files use the same endpoint. Legacy detail keeps the explicit generation confirmation. An edit previews proposed changes using the save rules.
- The client keys generation on serialized invoice input. After 900 ms of inactivity it sends the latest draft. Effect cleanup clears timers and aborts requests. Checks after fetch, body read and document load exclude obsolete results. The viewer keeps the last painted page during refresh and swaps a completed canvas into view. It cancels obsolete draws, destroys PDF.js loading tasks and workers on replacement or unmount, and disconnects the resize observer. It uses memory buffers directly without object URLs.
- The viewer provides previous and next page, page count, 50–300% zoom relative to fitted width, fit reset, enlarged view, scroll and responsive sizing. It rasterizes one page at a time with a 12-megapixel budget. Incomplete forms show validation guidance. A failed request offers retry and later valid changes refresh automatically.
- Added **pdfjs-dist 5.4.624** for consistent page and zoom controls on desktop and mobile. PDF.js displays the PDFKit output. The prebuilt ES module and worker load on demand from same-origin hashed assets. Direct ES module loading resolved an initial Webpack import error. An enlarged-view overlap found in Chrome was fixed by positioning the panel below the CMS header.

## Targeted verification

The isolated harness used loopback PostgreSQL with random test databases, a temporary Next.js copy, synthetic customers and bank details, temporary media and dedicated private PDF directories. It created the following invoices only after comparing preview safety snapshots.

| Fixture | Coverage | Equal-scale pages matched |
|---|---|---:|
| TERANG | Item billing, date range, optional due date blank, 50 equipment entries, invoice, two specification pages and terms | 4/4 |
| PARATAXIS package | VAT enabled, single date and due date | 1/1 |
| PARATAXIS section | VAT disabled, range and blank due date | 1/1 |
| PARATAXIS item | VAT enabled, single date and due date | 1/1 |

PDF.js rendered preview and download pages at scale 1 using the same canvas backend. All seven page PNG hashes matched. A PARATAXIS edit preview also matched the saved download. A rendered sheet review checked both templates, equipment continuation and the terms page. Each provisional lookup agreed with the subsequent uncontested allocation. The saved download and private file matched byte for byte.

**Read-only evidence.** Before and after each create preview, full invoice, sequence, submission and retired-number table snapshots and private directory listings matched. The same comparisons passed across browser interactions and historical billing checks. Repeated draft requests produced no invoice, submission, retired number, sequence advance or private file. The server uses a read transaction for preparation and reads media separately for rendering.

**Access and history.** Anonymous and editor requests returned 401 and 403 for preview and saved PDF reads. Admin requests succeeded. Invalid input returned 422. Updating the test issuer left the stored bytes intact. Missing and checksum-invalid fixture files each returned 503. Restoring the fixture returned the original bytes. A legacy record displayed the explicit generation action and retained its null reference. A historical PARATAXIS fixture with a non-unit frequency allowed metadata preview and rejected line-price changes with 422.

## Browser evidence

Playwright ran headless Chrome with an authenticated admin session against the disposable Next.js app. The browser fetched the saved PDF, draft responses, PDF.js module and worker over loopback.

| Interaction | Observed result |
|---|---|
| Detail and edit at 1600 × 950 | Stored and draft canvases rendered. Edit navigation to first visible canvas took 7.45 seconds with development compilation and the debounce included. |
| Delayed request and three rapid replacements | One delayed request and one latest request. The previous canvas remained visible. The final request carried the last name. Its canvas fingerprint changed and stayed stable after the obsolete request window. The sampled edit-to-check interval was 2.47 seconds including a 400 ms test wait. |
| Invalid field and simulated 503 | Validation and retry states appeared, the prior canvas remained visible and valid input recovered the preview. |
| Mobile emulation at 390 × 844 | Switching to preview produced a fitted 324 × 458 CSS pixel page. The 715 ms observation includes a 500 ms test wait and a previously loaded document. |
| Four-page TERANG | Visited pages 1–4 and returned to 3. Zoom in and out changed canvas size. Vertical and horizontal scroll, fit width, expand and collapse passed. |

These are local development observations. Mobile testing used viewport emulation. Device, network and memory benchmarks remain open. Draft generation requires valid invoice input. Previewing a proposed edit can reflect available media at edit time. Saved detail remains tied to the stored file.

## Engineering checks and cleanup

- Focused invoice math and PDF model tests passed 23/23. TypeScript without emit, targeted ESLint and git diff whitespace checks passed.
- One isolated production build passed and emitted the PDF.js module and worker. Turbopack warned that dynamic realpath checks in the private PDF directory guard broaden output tracing. Review deployment size and contents before distribution.
- The browser run used a temporary Webpack development server. An interrupted browser test left a disposable database. Its four fixture names, timestamp and private PDF keys were checked before cleanup. The final harness confirmed database and temporary application teardown. Temporary test servers and browser sessions ended. The existing PostgreSQL service remained available for the owner’s shutdown.
- Work stayed local. The pre-existing renderer edits, Sharp declaration, artwork and reference material were preserved. Development invoice records, production systems and issuer settings were outside the test fixtures. No staging, commit, push or R06 implementation occurred.

## Changed files

| Area | Files |
|---|---|
| Admin API and CMS forwarding | `app/api/v1/admin/invoices/preview/route.ts`, `app/api/cms/[...path]/route.ts` |
| Shared server preparation, lookup and rendering | `lib/server/invoices.ts`, `lib/server/invoice-numbering.ts`, `lib/server/invoice-pdf-storage.ts` |
| Form, viewer, detail and responsive controls | `components/cms/invoice-form.tsx`, `components/cms/invoice-preview.tsx`, `components/cms/invoices.tsx`, `app/cms/invoice-workspace.css` |
| Dependency and build tracing | `package.json`, `package-lock.json`, `next.config.ts` |
| Tracking and owner review | `docs/INVOICE_PROGRESS.md`, `docs/INVOICE_ROADMAP.md`, `docs/R05B_EXECUTION_REPORT.md` |

## Release gates

The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. Original licensed fonts and official registered-mark artwork remain deferred. R06 owner acceptance subsequently passed 50/50. R07 regression, client sign-off and deployment readiness remain in the roadmap. This report stops at R05B owner acceptance.

## Final owner disposition

Owner-approved at 24/25 with one accepted exception. The form scrolled to and highlighted the missing required field without displaying an explicit validation message. All R05B checks are resolved. See [combined R05 closeout](INVOICE_PROGRESS.md#r05-final-owner-closeout).

## R07.0 source checkpoint

R05 owner acceptance closed at 74/75 with one accepted validation-feedback exception. R06 owner acceptance closed at 50/50 PASS. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. Exact pre-incident source equivalence remains unproven. Functional recovery verification passed. R07 final regression, production readiness, Docker private PDF volume persistence and permissions, private routing and build tracing, paired database and private PDF backups, and R08 client approval and release remain open.
