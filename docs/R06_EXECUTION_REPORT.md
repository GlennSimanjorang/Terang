# R06 execution report

**R06 COMPLETE — OWNER APPROVED**

## Recovery and integrity

Before changing the recovered workspace, copied tracked worktree changes and non-ignored untracked files outside the checkout. Keep this private checkpoint local. It includes restricted references and assets.

- The recovery directory is retained outside the repository. The form digest below identifies the checkpoint.
- Form SHA-256 at checkpoint: 9b6bb76d91e3e949ade4cabec1306fe2ec93b3ffa46b780ca37d61e57246f3e3
- Source and checkpoint form hashes matched. Compared checkpoint files again before closeout. The checkpoint covers the 32 worktree files collected at the start, excluding the later isolated PDF directory. The Git base supplies unchanged tracked files.
- The interrupted run reported a Windows encoding failure during text output. The earlier recovery read matching Next client and SSR source maps with the approved notes editor and PDF viewer. The current two maps both contain the section workspace. They have advanced since recovery. Git history provides the R04 baseline. A targeted file search and VS Code history search did not establish a second original R05 snapshot. Earlier R05 reports and the prior R06.1 execution evidence establish the control behavior and accepted designs.
- Exact equivalence to every pre-truncation uncommitted line remains unproven. The checkpoint establishes functional continuity. No confirmed financial, PDF or persistence regression required a recovery repair. The owner-approved R05 count stands at 74/75 with the recorded validation-text exception.

## Implementation

| Phase | Result | Scope |
| --- | --- | --- |
| R06.1 | COMPLETE | Both template flows share a mounted draft, 58/42 desktop workspace, mobile PDF switch, unrestricted navigation, completion hints, Review, validation focus and discard confirmation. |
| R06.2 | COMPLETE | Mobile decimal entry, two-decimal precision, fraction-preserving arrow keys, wheel protection, whole-Rupiah guard and within-section inheritance. Retained the guarded number lookup from R05 and cleared stale settings failure on successful lookup. |
| R06.3 | COMPLETE | Added section controls to TERANG when multiple sections exist. Retained minimum one, populated confirmation, undo and historical lock. PARATAXIS has an editable show-management hint. Equipment uses ordered local groups and unpriced rows. |
| R06.4 | COMPLETE | Compact optional numbered Keterangan, count, reordering, mounted retention and CMS reset confirmation. Existing defaults and PARATAXIS notes semantics retained. |
| R06.5 | COMPLETE | Responsive editor and preview controls, language-independent history actions, detail tables and actions, issuer form grids. |

Assumptions: button and arrow controls provide keyboard-accessible reordering. Equipment persists through existing named rows. Empty categories are local draft structure. Consecutive identical names hydrate as one category. No new persistence or pricing mode was introduced.

### Files in this pass

- components/cms/invoice-form.tsx, invoice-preview.tsx, invoices.tsx and invoice-masters.tsx
- app/cms/invoice-workspace.css
- docs/INVOICE_PROGRESS.md, INVOICE_REQUIREMENTS.md, INVOICE_DECISIONS.md, INVOICE_ROADMAP.md and R06_EXECUTION_REPORT.md

The pre-existing R05 routes, private storage, renderer, numbering libraries, dependencies, template art and references stay in the owner's working tree. The renderer was exercised without editing it. No changes were staged or published.

## Integration evidence

Fresh loopback PostgreSQL database local_database was created from existing migrations. An isolated admin session and fixture bank accounts exercised actual authenticated route handlers. INVOICE_PDF_DIR pointed to the isolated private fixture directory. Tests used unique submissions. All updates and synthetic historical mutations targeted newly created records in that database.

- Preview POST returned HTTP 200 and PDF bytes for both issuers. Invoice rows, sequence state and private file listings matched before and after each preview. Preview used no submission.
- Create returned 201. Replay retained the ID. Edit incremented revision 0 to 1. Reusing revision 0 returned 409. TERANG billing included frequency. PARATAXIS excluded it. Date ranges went through the live handlers.
- TERANG persisted trimmed multiline notes and ordered equipment, including fractional quantity. The edit changed saved notes and retained the specification count. PARATAXIS retained free text. A test-only historical discount triggered a 422 on an attempted price/line change. Database snapshot and private bytes stayed identical across rejection.
- PDF.js extracted equal text page by page from the actual draft and private original for TERANG (three pages) and PARATAXIS (one page). Node extraction emitted standard-font-path warnings. This is a content check, not pixel-level artwork approval. The authenticated private GET returned the stored three-page document in Chrome.

## Browser evidence

Chrome ran the actual CMS components in a local component harness. In integration runs Playwright forwarded API requests to the repository's authenticated handlers using Web Requests and a real session. PostgreSQL, PDFKit, the PDF response and PDF.js were real. Navigation used an isolated router context. This did not exercise a deployed Next server, sign-in page or the entire CMS shell.

| Width | Observed |
| --- | --- |
| 1440 | Form 814 px, preview 590 px. Two preview responses changed from 74,382 to 74,327 bytes after draft edits. Desktop enlargement opened and closed. Rendered page 2, used Previous and Next, created and edited both templates. History, detail and settings fit. |
| 375 | PDF page 2 rendered on a 318 px canvas with mobile expansion hidden. Saved TERANG 1.25 x 12,000 = 15,000 with a named equipment row and notes. Reopened original notes and edited revision 1. PARATAXIS package 30,000,000 with 2.50% VAT produced 769,231 tax and 30,769,231 total across create and edit. History, detail and settings each measured 375 px with zero links, inputs or buttons beyond the right edge. |

Separate UI fixture runs used intercepted JSON and a static PDF. They checked direct navigation, invalid customer and description focus, progress marks, retained drafts, discard prompt, historical fieldset locking, mobile fit and zoom, retained active billing section and sticky action clearance. At 360 px the editor measured 322 px without horizontal scroll. At 320 px Equipment measured 282 px internally with matching scroll width. Additional observations:

- Comma and point fractions produced the expected amount. A third digit was rejected, ArrowUp moved 2.50 to 3.5, scrolling retained 3.5, and a negative paste retained the previous positive value. New rows retained the prior unit and fresh values.
- Empty section removal reduced two sections to one. Populated deletion prompted before removal. Review submission contained the retained section. Equipment add focused the new name. Category and item order, collapse, inheritance and populated deletion prompt were exercised.
- Notes started off with five defaults. Toggle retained edits. Cancel protected edited text, reset restored defaults, move and remove changed the payload, and exceeding the limit focused the count.
- Three rapid date changes produced a populated final read-only number. The effect guards responses by issuer, issue date and abort signal. No database autosave.
- No screenshots or confidential artwork are attached. Measurements and request outcomes above are the visual and integration evidence.

## Consolidated checks and limits

- Focused invoice math and PDF model tests: 23 passed, zero failed.
- TypeScript no-emit and targeted ESLint on the four invoice components passed. Git diff whitespace check passed with Windows line-ending notices.
- The checkpoint was functional. Exact source ancestry remains uncertain. Targeted checks covered representative edits and protected reads. Missing/corrupt stored files, legacy generation, all pricing transitions, native phone keyboards and full browser-shell navigation were outside this pass. No production build or complete historical suite was run.
- Keep the private fixtures for local follow-up. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. See the remaining release gates below.

## Owner acceptance

| Owner manual acceptance | Result |
| --- | --- |
| R06.1 Workspace & Navigation | 10/10 PASS |
| R06.2 Numeric Input | 8/8 PASS |
| R06.3 Billing & Equipment | 10/10 PASS |
| R06.4 Keterangan | 7/7 PASS |
| R06.5 Responsive & Polish | 10/10 PASS |
| Integration Smoke Check | 5/5 PASS |
| **Total** | **50/50 PASS, 0 FAIL, 0 PENDING** |

The owner independently verified full CMS navigation and physical mobile keyboard behavior. These manual results are separate from the 23 focused automated tests and the component harness checks.

The owner found the module more comfortable to use and approved all agreed functional and usability requirements. Overall aesthetics could improve. Record visual refinement as a non-blocking future backlog candidate outside the approved scope.

## Remaining risks and release gates

Exact source equivalence before the R06.1 encoding incident remains unproven. Targeted functional recovery checks and owner acceptance passed. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0.

Open gates: R07 final regression, production deployment readiness, Docker private PDF volume persistence and permissions, private PDF routing and build tracing verification, paired database and private PDF storage backup readiness, and R08 client approval and release.

## R07.0 source checkpoint

R05 owner acceptance closed at 74/75 with one accepted validation-feedback exception. R06 owner acceptance closed at 50/50 PASS. The owner authorized both current PARATAXIS production crops for repository inclusion and deployment at R07.0. Exact pre-incident source equivalence remains unproven. Functional recovery verification passed. R07 final regression, production readiness, Docker private PDF volume persistence and permissions, private routing and build tracing, paired database and private PDF backups, and R08 client approval and release remain open.
