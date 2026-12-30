# R07-FQC | Hybrid Professional owner review

**PARTIAL — owner acceptance pending.** This addendum follows the [local R07 regression](R07_EXECUTION_REPORT.md). The accepted two-template requirements and DEC-08/09 workflow remain the baseline. The initial R07 tracing, packaging, issuer test and lint changes are retained. No backend changes were required.

## Findings and changes

| ID | Status | Implementation and evidence |
|---|---|---|
| FQC-01 | Partial | Numbered section heading, explicit localized remove action, automatic scroll and focus on the inserted heading. Confirmation now includes title-only edits and more than one row. Existing undo, minimum and historical guards retained. See reproduction below. |
| FQC-02 | Implemented | Detail action row with primary stored download, compact title and metadata, emphasized final amount. Existing legacy generation flow retained. |
| FQC-03 | Implemented | Billing and specs use local horizontal scrolling, 720 px minimum, 230 px description space, multiline first column and nonbreaking numeric cells. Ordered equipment category headings replace repeating cells. Existing desktop sticky slot and stored preview source retained. |
| FQC-04 | Implemented | Notes remain under TERANG totals. Compact numbered two-row resizable fields, indexed icon labels and titles, counter and supporting copy. Added entry focus targets the textarea. Existing confirmation, default wording, character limit and draft binding retained. |
| FQC-05 | Implemented | Compact form heights, section separators, clearer grouping and mobile targets inside the existing editor. No changes to editor steps or calculations. |
| FQC-06 | Implemented | Flexible search and template group plus visible live result count using the current result page. Existing filters, pagination and create link retained. |
| FQC-07 | Implemented | Compact rows, single-line invoice links and right-aligned tabular amounts. Customer and event names wrap in full. Mobile cards retained. |
| FQC-08 | Implemented | Localized icon actions in a native browser popover with keyboard opening, Escape and outside dismissal. Existing CMS buttons, links and deletion dialog. An initial mobile menu opened partly off screen because the trigger aligned left. Clamped horizontal position to the viewport. |
| FQC-09 | Partial | Localized invoice actions, section titles, step captions, note controls, headings and price labels through the existing language hook. Kept invoice values, template names and commercial text verbatim. A complete bilingual string inventory remains open. |

### Section removal diagnosis

Chrome with the previous standalone build, new invoice, billing, add a second section. At 1280 × 850 the action group began at y=1004. At 390 × 850 it began at y=1188. In both cases the editor appended below the visible area without moving focus. The generic Hapus label was hard to distinguish from line and category removal. When scrolled into view, the empty section did disappear on both templates. An unconditional failure of the click handler was not reproduced.

A second defect was confirmed by inspecting the population predicate. It ignored title-only changes and extra untouched rows. Those could disappear without a confirmation. The new handler preserves the existing CMS confirmation and treats those cases as meaningful data. Only one TERANG group hides its optional title and controls. Count actual groups, not visible control bars. A single PARATAXIS section keeps removal disabled. Historical locked billing remains disabled.

### Evidence and fixture boundaries

Screenshots from synthetic fixtures are local, outside source control, in qa-screenshots/R07-FQC. Before images fqc-original-1280.png and fqc-original-390.png show the initial add viewport. After images fqc-title-WIDTH.png capture title-only data, fqc-billingWIDTH.png capture removal in edit mode and fqc-menuWIDTH.png and fqc-detailWIDTH.png capture the history popover and detail. They are intermediate captures. The last label and focus adjustments were checked separately. No original PDFs used. The report records viewport geometry because screenshots taken before scrolling cannot show controls below the fold.

Chrome desktop browser, disposable PostgreSQL, temporary seed accounts, private PDF directory and temporary Next development projects. Each width below used an 850 px create viewport and 860 px edit viewport. Screens and interactions were sampled across templates.

| Width | Template | Create | Edit and layout |
|---|---|---|---|
| 1280 | TERANG | Empty removal, title-only cancel and confirm passed | Saved two-section fixture reduced to one in draft. Detail canvas visible. |
| 1440 | PARATAXIS | Same three checks passed | Saved two-section fixture reduced to one in draft. Detail canvas visible. |
| 360 | TERANG | Same three checks passed | Saved two-section fixture reduced to one in draft. Mobile form accessible. |
| 390 | PARATAXIS | Same three checks passed | Saved two-section fixture reduced to one in draft. Mobile form accessible. |

No positive document scroll-width delta in these billing, menu or detail samples. History used a long synthetic customer and event. TERANG included 32 equipment rows. Keyboard Enter opened the options, Escape left zero open popovers. Mobile panel bounds after correction were x=8 through 232, y=620 through 808. Native browser dismissal used. No physical device session. Earlier R06 keyboard acceptance stands.

### Files and automated verification

- components/cms/invoice-form.tsx, components/cms/invoices.tsx and app/cms/invoice-workspace.css implement the UI changes.
- scripts/invoice-section-regression.mjs adds isolated Playwright coverage. Use the existing loopback test configuration and CMS_TEST_BROWSER pointing to installed Chrome. Run node scripts/invoice-section-regression.mjs. Both templates passed blank removal, viewport visibility, title-only cancellation and confirmation, and minimum checks.
- npm run test:regression:invoice passed including fixed issuers, both workflows, authorization, private PDF download, stale edit and disposable cleanup. TypeScript noEmit and ESLint on both TSX files and the new script passed. Git diff whitespace check passed with local line-ending notices.
- docs/INVOICE_PROGRESS.md and docs/INVOICE_ROADMAP.md track this addendum. The previous production artifact supplied the before comparison. Current Chrome checks used development builds. The next consolidated run and release build await owner approval.

### Final language and live preview probe

The English history menu showed View invoice, Edit, Download PDF and Delete. The English edit session displayed ordered note controls. Edited the first entry, moved it down, disabled and re-enabled the list, then verified its text in position two. Evidence fqc-notes.png. Both synthetic edits changed the live gross value from Rp40,000 to Rp20,000 after removal. Preview HTTP 200 payload sizes before and after were 76,295 and 76,218 bytes for TERANG and 44,368 and 44,227 for PARATAXIS. The TERANG session also edited notes. Both persisted amounts remained 40,000 as intended for unsaved edits. This confirms preview refresh and calculated UI changes. A PDF text extraction for these edits, an edit-save-reopen round trip and all menu action side effects still need owner QC. No financial or preview implementation changes.

### Limitations and remaining gates

No exact reproduction of a visible enabled removal button ignoring a click. Request the specific template, billing mode and steps if it recurs. New edit fixtures were ordinary item-mode invoices. Historical protection relies on the unchanged locks and R07 legacy evidence. Mobile widths are Chrome emulation. The new menu uses native popover support, so check the owner's browser. Long equipment was seeded and navigation to detail checked. Every scroll position, equipment cell, permission variant and localized message was not individually inspected. Stored PDF rendering, notes persistence, filter results and mobile preview interactions retain the earlier R07 evidence for unchanged paths. Screenshots and one-off probes are synthetic.

### Consolidated owner QC checklist

- [ ] On each template, add a section, locate its heading without hunting, remove blank, cancel populated deletion, confirm and compare total and preview. Save and reopen a disposable edit. Check one locked historical draft stays protected.
- [ ] Check the notes order, optional state, count, reset confirmation, saved content and approved phrasing.
- [ ] Inspect a history search, template filter and pagination. Use keyboard and touch to open and dismiss actions. Verify view, edit, download and cancel delete.
- [ ] Review detail header, narrow table scroll, long description, category headings, total and sticky stored preview. Check page and zoom controls.
- [ ] Inspect the two languages at phone and desktop widths. Verify action reachability, unsaved guard and validation on a different tab.
- [ ] Record one acceptance decision. After owner approval require consolidated regression, final production build, artifact inspection, Docker permissions and persistence, server routing and matched recovery. No R08 or deployment initiated.

## Owner follow-up | History and issuer settings consistency

**Targeted checks passed. Owner acceptance pending.** This review covers only the two tab surfaces. The preceding FQC findings and release gates still apply.

### Reference implementation and changed files

- Compared the live Users page and components/cms/users.tsx with the history list in components/cms/invoices.tsx. Reused cms-users-toolbar, cms-users-search with the SEO search icon, cms-users-filters, cms-users-select, cms-users-list, cms-users-table and cms-users-list-footer. This gives History the same compact search, row spacing, dark panel, type, border, hover and footer. The count uses the current page length and the API pagination total. No additional summary cards or filtering options.
- Extracted the Users popover, positioning and keyboard handling into components/cms/row-action-menu.tsx. Both pages use RowActionMenu with their own actions. Invoice links remain links. Download failure feedback stays visible after closing the menu. Delete still uses the existing confirmation.
- Compared Website Settings and components/cms/site-settings.tsx with components/cms/invoice-masters.tsx. Shared SettingsCard and SettingField now live in components/cms/settings-card.tsx. Issuer IDs distinguish repeated controls while field names still map to their original validation paths. Reused cms-settings-form, cms-settings-pair, icons, field controls, button classes and PendingButton. Both issuer forms retain their own submit handlers and template-specific fields. No change to payload, numbering, validation constraints or storage.
- app/cms/invoice-workspace.css removes superseded history and fieldset presentation. History keeps all seven columns and scrolls within its own region when narrow, with actions pinned right. Number, money and date stay on a single line. Customer and event names wrap. Settings retain two desktop columns and stack on phones. The account holder gets a full row. Shared card containers determine when input pairs stack.

### Screenshot comparison

Local Chrome screenshots using synthetic data. Evidence is in the existing ignored QA directory, separate from earlier review material. The development indicator is visible in some captures. The owner can compare the same viewport and language before and after.

| Surface | Desktop 1440 px | Mobile 390 px |
|---|---|---|
| History | [Before](../qa-screenshots/R07-FQC/CMS-consistency/qc-before-invoices1440.png) / [After](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-invoices1440.png) | [Before](../qa-screenshots/R07-FQC/CMS-consistency/qc-before-invoices390.png) / [After](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-invoices390.png) |
| Invoice Settings | [Before](../qa-screenshots/R07-FQC/CMS-consistency/qc-before-invoices-settings1440.png) / [After](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-invoices-settings1440.png) | [Before](../qa-screenshots/R07-FQC/CMS-consistency/qc-before-invoices-settings390.png) / [After](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-invoices-settings390.png) |
| Website Settings | [Desktop reference](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-settings1440.png) | [Mobile reference](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-settings390.png) |
| English History | [Desktop](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-en-history1440.png) | [Mobile](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-en-history390.png) / [Actions](../qa-screenshots/R07-FQC/CMS-consistency/qc-en-menu.png) |
| English Invoice Settings | [Desktop](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-en-settings1440.png) | [Mobile](../qa-screenshots/R07-FQC/CMS-consistency/qc-final-en-settings390.png) |

[Loaded User Management reference](../qa-screenshots/R07-FQC/CMS-consistency/qc-compare-users.png) / [Long names at 1280](../qa-screenshots/R07-FQC/CMS-consistency/qc-compare-long1280.png) / [Long names at 360](../qa-screenshots/R07-FQC/CMS-consistency/qc-compare-long360.png).

### Verification

- Used installed Chrome through Playwright on temporary Next development copies. Each session used a new loopback PostgreSQL database, synthetic admin, independent private PDF root and upload directory. Test databases and application directories were removed after the checks.
- Verified Indonesian and English at 1440 and 390 CSS pixels. The search field and right filter sit on one line at desktop width and wrap on mobile. The initial 390 px check exposed a clipped Indonesian template option. Widened its wrapper and pinned the action column. Final mobile history scroll area measured 352 px for 840 px of content. Additional 1280 and 360 px long-label checks found no document overflow. The invoice number, total and date had computed nowrap. The menu stayed within the viewport, including x=160 through 334 at 360 px.
- With two invoices, search and template selection each returned one row. Enter and arrow keys opened the menu. Home and End moved focus, Escape dismissed it. View and edit reached their existing routes. PDF download completed without a browser error. Delete opened the destructive dialog and was canceled. No deletion was executed. The extracted menu also opened on User Management.
- A second fixture had 22 invoices. The footer showed 20 of 22 then 2 of 22. Previous restored 20 rows and TERANG filtering returned 11 of 11.
- TERANG and PARATAXIS each saved through its own PUT with HTTP 200. Both changes persisted after reload. A separate single-issuer save preserved the other issuer name. An empty required business name triggered native valueMissing. The existing disabled numbering constraints and preview remain. Number changes and media replacement were outside this visual test.
- TypeScript noEmit, targeted ESLint on six changed TSX files and git diff --check passed. No repository-wide suite or release build ran for this styling change.

### Limitations and owner review

Browser widths were emulated. Narrow screens need horizontal scrolling within the history table to see all seven columns. Capture fixtures contain no real invoices. A development hydration warning appeared on the Users reference page near the search input. It did not prevent the table or keyboard menu check. The final consolidated regression and production build remain due after acceptance.

- [ ] Compare History with Users at desktop and phone widths, including the filter, pinned action column, footer and menu.
- [ ] Compare both issuer forms with Website Settings in both languages. Check long payment names, TERANG signature section and separate save buttons.
- [ ] Record owner acceptance with the previous FQC checklist. Deployment and recovery gates remain pending. R08 is unopened.

## Final refinement

**PARTIAL overall. Local implementation and automated QC complete. Owner acceptance pending.** This section supersedes older component lists and owner checklists for the current candidate. No client release or deployment has been approved.

### Integrity and scope

An external, pre-edit recovery copy of the tracked and untracked worktree, binary patch and HEAD record was created in the local temporary directory under R07-Final-a4bf73f9-be73-44d4-a586-51afd55f0a4c. The 10 review files and two reference files match their checkpoint bytes. The accepted uncommitted R07 changes remain in the working tree. No schema, migration, package, security-policy or numbering change. No staging, commit, push or deployment.

The audit started with Users, Website Settings, Media Library, SEO and the CMS confirmation pattern. User rows and menus, shared setting fields and cards, the media picker, field issue styles, sticky workspaces, CMS buttons, the language hook, and the existing neutral and destructive dialogs supplied the patterns. Dark panels, borders, focus, muted text, destructive text and lime accents reuse CMS tokens. The app uses the same authenticated PDFKit and PDF.js path as the preceding candidate.

### Findings, causes and checks

| ID | Implementation | Current local evidence |
| --- | --- | --- |
| FQC-24 | Audited first. Invoice-specific overrides had diverged from shared control and panel styling. Scoped the changes to these workspaces and the login state. | Compared against the CMS reference implementations. Four target viewport widths, both languages, synthetic captures. |
| FQC-10 | Settings previously inferred presence from media IDs. The renderer could instead read bundled assets. A role-protected, uncached thumbnail route shares the effective artwork decision and reports configured, default, missing or unavailable. | Verified three template thumbnails, two synthetic configured references, a missing managed image and a 200 settings update retaining both configured IDs. |
| FQC-11 | The live route required complete save text, so the viewer could have nothing to display. Substitute clearly identified sample text for blank names, section titles and descriptions in preview only. Keep numeric, date, authorization, size and template checks. Mark incomplete output as draft. | First actual PDF on both templates. Filling billing first worked. An early due date retained the previous PDF with invalid status. Correcting it resumed updates. No preview writes observed. |
| FQC-12 | Internal paths and native messages could reach the UI. Localized prompts, invalid indicators, step state, compact shortcuts and focus after mounting now use the field mapping. | Invalid due date and recovery, review to customer-name focus, incomplete and complete review, local login field alerts. |
| FQC-19 | Internal anchor clicks previously used browser confirmation. The editor now uses the CMS dialog for sidebar and cancel, with the intended destination retained. Browser-controlled unload still uses beforeunload. | Keep Editing preserved the draft. Discard proceeded to the intended destination. Tabs and mobile switches retained form state. |
| FQC-21 | Per-point controls repeated the same list structure. One optional multiline control retains disabled entries, normalized count and confirmed reset. | Toggle round trip and save. Two lines separated by an empty line persisted as two newline-separated points. |
| FQC-22 | Existing category and equipment controls needed consistent target sizes. Kept arrow ordering, disabled bounds, grouped rows and confirmations. | Added and moved synthetic equipment. Browser order assertion passed. |
| FQC-23 | A shared section UI exposed unused TERANG headers. Hide those controls and move lines within or across backing groups. Keep one minimum item and support item removal and undo. | Existing two-section TERANG edit, cross-boundary move and reopen preserved both groups and the new order. PARATAXIS empty removal, cancel, populated removal, confirmation, minimum, save and reopen passed. |
| FQC-13 | The duplicate detail tables compressed text and competed with the stored document. Replaced them with a compact identity and metadata header. | Detail screenshots at mobile and desktop widths. Verified authorized downloads, detail actions and legacy behavior. |
| FQC-14 | Detail shared the editor's optional preview layout. Stored PDF now occupies the document area with page, zoom, fit and expansion controls. | PDF.js rendered page 2 of 3 and a separate expanded view. Confirmed corrupt-file feedback, missing-file response and explicit legacy provenance. |
| FQC-15 | Aligned deletion controls with the CMS destructive action and existing confirmation style. | Detail and editor inspection, cancellation and confirmation in a disposable section. |
| FQC-16 | An independent opaque sticky cell concealed row hover. Applied the row background treatment to all cells on hover, focus and open menu. | Checked selectors against Users and sticky positioning. History behavior retained. |
| FQC-17 | Repeated chrome and inconsistent fields reduced usable space. Used flat groups, shared control dimensions, multiline descriptions and compact sticky actions. | Chrome viewport checks included form, billing, review, settings, detail and mobile preview. |
| FQC-18 | Review exposed raw codes and unformatted dates. Grouped the summary and added edit links, localized dates, applicable pricing and totals, and equipment and notes summaries. | Checked incomplete and completed reviews, correction focus and successful saves for both templates. |
| FQC-20 | The same invalid-email branch covered empty and malformed email. Login now gives field guidance and a distinct localized failure alert. | Missing email and password, malformed email, real bad credentials, successful login, simulated 429, 500 and interrupted network. Auth backend and rate limits remain in place. |

### Regression evidence

All browser and persistence checks used isolated PostgreSQL databases, fixture users, local mail and media fixtures and disposable private PDF roots. No client or development issuer changes were used. Browser checks ran in desktop Chrome via Playwright, including viewport emulation. The production app ran on loopback from an isolated standalone Next build.

- **Preview**. First load skipped the edit delay. In one controlled sample the request started about 44 ms before the post-navigation template wait returned. Initial HTTP and response-to-observation times were 248 and 639 ms. On a later billing edit the input-to-request interval measured 887 ms, HTTP including server generation and loopback transfer 119 ms, response end to replacement PDF.js canvas 154 ms. A separate Indonesian run observed requests around 543 and 670 ms. These are local samples, not isolated PDFKit CPU timings or service guarantees. Kept the existing 900 ms debounce and abort handling.
- **Persistence**. Before and after preview-only checks matched invoice and submission counts, sequence rows and the private directory listing. Automated checks require a PDF from incomplete display text, rejection of invalid VAT and rejection of incomplete saves. The valid preview and saved document had equal layout-preserving extracted text for TERANG and PARATAXIS per item, package and section with 2.5% VAT. This is text equivalence, not binary identity. The browser changed through all three modes, rendered previews and saved a PARATAXIS invoice. TERANG notes survived save and retrieval. Production checks included Indonesian and English.
- **Protected records**. Authenticated reads matched stored bytes. A synthetic legacy adjustment rejected modified charges with 422 and preserved the previous PDF. A metadata edit retained the discount and total. Opening a legacy record did not create a PDF. Unauthenticated reconstruction returned 401 and unconfirmed reconstruction returned 422. Explicit admin confirmation recorded reconstructed provenance. Missing and corrupt fixture documents returned 503 without replacing the reference. Private fixture teardown passed.
- **Regression runner**. Content, auth, media, invoices, API consistency and seed produced 65 PASS lines including cleanup in one full run. Windows PowerShell reported exit 1 for the redirected wrapper because Node wrote a module-format warning to stderr. The final seed command was repeated with native exit capture and returned 0. The expanded invoice regression passed separately with exit 0. No test rule was suppressed. The section browser script passed both flat rows and named sections. The invoice unit command passed 23 of 23. Final TypeScript without emit, ESLint over the repository and Git whitespace checks passed. Git reported its existing line-ending conversion warning for the progress file.
- **Build**. Built in a clean disposable source copy without the project environment or client uploads. Next production compilation and TypeScript completed. Standalone build exited 0, generated 30 static pages and included both invoice handlers. Next reported an ignored parent-directory lockfile. Static files and public assets were copied into the isolated standalone layout for tests. The final rebuild followed copy, label and missing-artwork handling adjustments. The final app sources matched the build copy byte for byte. The last targeted production run covered both template previews, unavailable artwork, PARATAXIS pricing and creation, PDF expansion, login validation and English viewport checks.
- **Test harness corrections**. Loopback origin and cookie scope were aligned after a browser navigation timeout. A seed media URL outside the managed naming convention was replaced in a fresh disposable fixture with a generated PNG under a managed UUID. A pricing test initially waited for a change dialog when reselecting the current mode. The corrected test changes only different modes and asserts the resulting selection. These failures were in the probes. They did not lead to validation or access bypasses.

### Evidence and changed files

Local screenshots of synthetic fixtures live in the ignored [comparison folder](../qa-screenshots/R07-FQC/final-10-24/). Use matching filenames in before and after. There are 13 baseline and 49 candidate captures. The baseline was run separately using the recovery copy. Widths are CSS pixels. The screenshot set spans development baseline and isolated production runs, including targeted reruns. Login error and configured media examples are synthetic. No password or token is included in report text.

| Surface | Before | After |
| --- | --- | --- |
| Settings artwork | [Original](../qa-screenshots/R07-FQC/final-10-24/before/art.png) | [Effective defaults](../qa-screenshots/R07-FQC/final-10-24/after/art.png) and [synthetic configured media](../qa-screenshots/R07-FQC/final-10-24/after/configured.png) |
| Desktop billing | [Original](../qa-screenshots/R07-FQC/final-10-24/before/billing1440.png) | [Flat billing](../qa-screenshots/R07-FQC/final-10-24/after/billing1440.png) |
| Mobile editor | [Original](../qa-screenshots/R07-FQC/final-10-24/before/create390.png) | [Form](../qa-screenshots/R07-FQC/final-10-24/after/create390.png) and [draft](../qa-screenshots/R07-FQC/final-10-24/after/preview390.png) |
| Review | [Original](../qa-screenshots/R07-FQC/final-10-24/before/review1440.png) | [Structured review](../qa-screenshots/R07-FQC/final-10-24/after/review1440.png) and [completed draft](../qa-screenshots/R07-FQC/final-10-24/after/complete.png) |
| Stored document | [Original](../qa-screenshots/R07-FQC/final-10-24/before/detail1440.png) | [Document](../qa-screenshots/R07-FQC/final-10-24/after/detail1440.png) and [mobile](../qa-screenshots/R07-FQC/final-10-24/after/detail360.png) |
| Login | [Original](../qa-screenshots/R07-FQC/final-10-24/before/bad-email.png) | [Field error](../qa-screenshots/R07-FQC/final-10-24/after/bad-email.png) and [authentication failure](../qa-screenshots/R07-FQC/final-10-24/after/credentials.png) |

Application changes relative to the pre-batch recovery tree:

- In components/cms, auth.tsx, core.tsx, invoice-form.tsx, invoice-masters.tsx, invoice-preview.tsx and invoices.tsx. In app/cms, invoice-workspace.css.
- The CMS API dispatch route, the admin invoice artwork and preview routes, and lib/server/invoice-pdf-storage.ts, invoice-pdf.ts and invoices.ts. The backend scope covers renderer asset resolution, admin-only thumbnail inspection and ephemeral draft normalization and labelling. Stored document retrieval and strict save validation retain their original authority.
- scripts/invoice-regression.mjs and scripts/invoice-section-regression.mjs. The updated tests cover draft isolation and the different item and section policies. Temporary browser harnesses and the production build are outside the worktree.
- Requirements, decisions, roadmap, progress, R07 execution and this report. Earlier local R07 edits, including the tracing correction, are retained.

### Remaining gates

No unresolved critical or high issue identified in this batch. Physical keyboard and touch, assessment of the final visual details, exhaustive translation review, production load and infrastructure verification remain open. Prior keyboard acceptance applies only to the previous device session. Chrome viewport checks at 360, 390, 1280 and 1440 showed no page-width overflow. Screenshots and automated interaction checks cannot establish physical-device behavior.

After acceptance run the final consolidated regression and build on the accepted tree. Retain the Docker and target-host checks from R07, including the private mount, runtime identity, PDF worker and bundled artwork, file persistence through recreation, private routing, coordinated PostgreSQL and PDF recovery and rollback verification. No server deployment or R08 work was performed. Suggested review boundaries are artwork and progressive preview, editor and detail presentation, scoped CMS authentication feedback, then regression evidence and documentation.

### Owner acceptance pending

1. Create TERANG with equipment and optional notes, check the update from sample draft to final totals, then download the PDF.
2. Create PARATAXIS using the applicable pricing mode and VAT, check the review and download the PDF.
3. Reopen an invoice, remove or reorder applicable items or sections, check totals, save and reopen to confirm the result.
4. Update one issuer setting and reopen Settings. Verify effective artwork, contact and numbering configuration for both issuers.
5. Complete an invoice on a physical mobile device, including numeric entry, Form and Preview switching, review and download.
6. Switch Indonesian and English, check login feedback, correct an error from Review, then keep and discard unsaved changes on internal navigation.

## Owner corrections

**READY for owner correction review.** The recorded owner acceptance is **5/6 PASS, 0 FAIL, 1 PENDING**. Physical mobile remains pending. The previous implementation report and screenshots document an earlier build. This entry supersedes the earlier owner checklist for the correction batch.

### Recovery and corrections

Compared the resumed files with the external pre-correction recovery tree and the baseline captures. The interrupted work contained 17 action component uses and partial validation wiring. The original width-only PDF implementation was still present. The settings banner had been removed together with an accepted helper and its two uses. Recovered only the missing thumbnail helper, import and calls. No component was truncated on the final tree. The original checkpoint and earlier uncommitted changes remain available. The 10 local review and 2 reference files match their checkpoint bytes.

| Correction | At resumption | Confirmed cause, work and result |
| --- | --- | --- |
| FQC-24A | PARTIAL | Per-editor text, arrows and cross buttons used different styling. Completed scoped styling around the shared CMS Icon, icon button, secondary button and destructive tokens. Used arrows, chevrons, trash and plus with localized names and titles. Ordering, disabled bounds, undo, confirmation and state decisions stay in their original handlers. **COMPLETE** |
| FQC-12A | PARTIAL | The completeness map was also driving errors on visited tabs. Kept live validity and progressive draft rendering separate from exposed errors. Blur checks the individual field. Next checks the active step and Save checks the full form. Direct tabs stay open. An isolated test found that a previously corrected field could show its old error on a new edit. Released its obsolete check and verified the timing again. **COMPLETE** |
| FQC-12B | PARTIAL | Validation links had been large buttons and some errors existed only in a footer. Added localized inline associations, invalid borders, contextual links, step navigation, reveal, scrolling and focus. Errors disappear when corrected. **COMPLETE** |
| FQC-14A | NOT STARTED | Canvas scale depended on width only. The fixed expanded panel had no relationship to page proportions. The saved viewer and Option B dialog start with the lesser of available-width and available-height scales for the actual page. The ResizeObserver measures the PDF scroll content area after toolbar, margins, padding and gutters. Kept the existing PDF.js render task and pixel limit. Editor starts at Fit Width. **COMPLETE** |
| FQC-14B | NOT STARTED | A fixed section and Collapse lacked the shared dialog lifecycle. The existing CMS Modal now provides the close icon, Escape, focus containment and transition. Backdrop handling is opt-in and verifies the pointer sequence. The viewer restores focus and its inline view while keeping the selected page. **COMPLETE** |
| FQC-10A | PARTIAL | The static instructions rendered irrespective of the effective artwork. Removed that banner and retained the existing configured/default decision, thumbnail, origin and media picker. Only a failed check or unavailable artwork needs local feedback. **COMPLETE** |

### Targeted verification

- Isolated Next.js application, Chrome, disposable loopback PostgreSQL clusters, fixture-only media and private PDF directories. The original local PostgreSQL listener was unavailable at resumption. The harness used random ports and SCRAM credentials and stopped only its own test servers. Console evidence confirms database and temporary app cleanup. No client invoice, signature, logo or media association was changed. No commercial renderer, numbering, save schema, tax or price change.
- **Actions and timing**. English TERANG at 1440 pixels. Direct tab visits and Add Item remained quiet. Next revealed the first empty description inline and focused it. Correction cleared the flag. Verified item up and down, disabled end stops, deletion, re-add and equipment item and category reordering, collapse, expand, removal and confirmation cancellation. Each tested editor action had a localized title and accessible name. The equipment check also moved an item in both directions, deleted one, and checked disabled limits in billing.
- **Navigation**. Visiting Review alone produced no error links. Save exposed three issues. Focus landed on customer name. Selecting Item 2 opened billing, scrolled to and focused its description. Correction removed that link. Re-clearing a valid customer stayed quiet until Tab. Indonesian PARATAXIS at 360 pixels verified new empty sections, order in both directions, removal, item order, Next, Save, validation focus and mobile Form/PDF switching. The measured mobile item action was 44 by 44 CSS pixels. Actual preview requests returned 200 during incomplete editing. Captured pages showed no document-level horizontal overflow.
- **PDF**. Synthetic three-page stored TERANG invoice opened fully centered at 1280 by 900. The initial canvas measured 435 by 615 CSS pixels inside 978 by 640. The modal measured 531 by 828 with a 480 by 679 canvas. Fit Page had no overflow on the first and second pages, after manual zoom and refitting, or following resize to 360 by 700. At 390 by 844 the inline fitted canvas measured 336 by 475 and the modal page measured 332 by 470. At 360 the modal canvas was 304 by 430. Verified page selection, larger and smaller zoom, Fit Width, Fit Page, scrollability when zoomed and centered refitting. Inside clicks stayed open. Escape, outside click and close icon all dismissed. Focus returned to Expand. Page 2 remained selected and the prior zoom and vertical offset of 100 pixels were recovered. A first probe incorrectly expected a manually zoomed surface to refit on resize. The corrected probe explicitly requested Fit Page. An earlier selector counted the Expand trigger in the dialog after it had moved to the shared close icon. The corrected probe located only the six document controls.
- **Assets**. Both synthetic logos from managed media and the template signature produced three thumbnails without the banner. Taking only fixture images offline showed local missing states on those two cards. The unaffected template default remained available. Effective media resolution and issuer writes were untouched. No owner media was queried for these tests.
- **Tooling**. Final TypeScript without emit and scoped ESLint on the five edited TSX files returned 0 with empty diagnostic logs. Git whitespace checks passed. Initial targeted lint identified a leftover unused notes-length flag. Removed the unused flag and retained schema validation and the character counter. One browser probe selected the error text as well as the field with a partial ID. The corrected selector uses the input path. A cold dev route exceeded an initial navigation timeout. The successful isolated checks allowed compilation on first navigation. Only correction-specific scenarios were exercised. The full R07 matrix and release build remain reserved for the accepted tree.

### Review evidence

Local synthetic Chrome captures are stored under [qa-screenshots/R07-FQC/acceptance](../qa-screenshots/R07-FQC/acceptance/), excluded from Git. These include the [original editor](../qa-screenshots/R07-FQC/acceptance/before/editor.png), [new rows](../qa-screenshots/R07-FQC/acceptance/after/editor.png), [equipment](../qa-screenshots/R07-FQC/acceptance/after/category.png), [mobile section controls](../qa-screenshots/R07-FQC/acceptance/after/sections.png), [inline guidance](../qa-screenshots/R07-FQC/acceptance/after/inline.png), [English validation links](../qa-screenshots/R07-FQC/acceptance/after/links.png) and [Indonesian mobile links](../qa-screenshots/R07-FQC/acceptance/after/mobile-links.png).

Compare the [old detail](../qa-screenshots/R07-FQC/acceptance/before/detail.png) and [default fit](../qa-screenshots/R07-FQC/acceptance/after/detail.png), the [old expansion](../qa-screenshots/R07-FQC/acceptance/before/modal.png) and [page modal](../qa-screenshots/R07-FQC/acceptance/after/modal.png), including [390-pixel emulation](../qa-screenshots/R07-FQC/acceptance/after/modal390.png). Settings evidence includes the [old instruction](../qa-screenshots/R07-FQC/acceptance/before/assets.png), [new header](../qa-screenshots/R07-FQC/acceptance/after/assets.png), [effective images](../qa-screenshots/R07-FQC/acceptance/after/art.png) and [missing fixture](../qa-screenshots/R07-FQC/acceptance/after/missing.png).

Correction code is confined to components/cms/invoice-form.tsx, components/cms/invoice-preview.tsx, components/cms/core.tsx, components/cms/invoice-masters.tsx and app/cms/invoice-workspace.css. The settings-card markup, CMS Icon, buttons, native dialog, language helper, color variables and issue classes are reused. The modal flag defaults off for existing callers. No new package or migration. Temporary harnesses were moved out of the repository. Documentation updates cover requirements, decisions, roadmap, progress and the two R07 execution reports.

### Verification boundary

The previous wrapper discrepancy is explained in [the native process record](R07_EXECUTION_REPORT.md#owner-corrections-and-native-process-result). All six suite logs reached completion. A warning-only npm probe returned native 0 and PowerShell false after stderr redirection. The earlier wrapper exit 1 remains recorded. No additional full repository pass was run.

Physical mobile, owner sign-off on this batch and deployment verification remain open. The fit measurements used portrait pages and synthetic data. Other aspect ratios follow the current PDF.js viewport, but a separate landscape PDF fixture was not exercised. Chrome emulation does not establish physical touch, keyboard or real-device performance. Retain the accepted release gates, including the final post-acceptance regression and build, container runtime and persistence, private storage protection and paired recovery. No staging, commit, push, deployment or R08 activity.

### Short owner correction review

- [ ] FQC-24A. Try add, arrows, category chevrons and trash in both templates and TERANG equipment.
- [ ] FQC-12A. Add a blank row, visit another tab, then compare blur, Next and Save.
- [ ] FQC-12B. Use a validation link to correct a specific line and check that the issue clears.
- [ ] FQC-14A. Open detail and expand the PDF, then try Fit Page, Fit Width, zoom and page changes.
- [ ] FQC-14B. Close by icon, Escape and backdrop and check the page, scroll, zoom and focus.
- [ ] FQC-10A. Confirm both logos and the default TERANG signature without a general selection warning.

### Final UI correction follow-up

The resumed focused check confirmed the existing destructive hover treatment and validation presentation, and retained the accepted work. Reduced TERANG equipment category separation from 36px to 24px; PARATAXIS section spacing remains 24px and item spacing is 16px. Corrected the focused smoke assertions to match the approved viewer behavior: no Fit Page toolbar button, inline viewer retains its previous width sizing, and only the expanded modal opens in Fit Page mode.

Focused Chrome smoke passed for billing, equipment and saved-PDF viewer: destructive hover and disabled states, validation timing and clickable correction links, spacing, inline versus modal sizing, page navigation, zoom, Fit Width, and close icon, backdrop and Escape dismissal. TypeScript and `git diff --check` passed on the final implementation. No full suite, production build or viewport matrix was rerun. Physical mobile acceptance and deployment gates remain pending.

### Review and section layout follow-up

Restored four Review information cards using the existing draft state: invoice, customer, event (including TERANG equipment edit navigation), and billing/totals. Edit actions remain connected to the existing information, billing and equipment steps. PARATAXIS section CSS now visually orders items, Add Item, divider, section controls and the full-width title field without changing form data or handlers. Validation borders and helper spacing reuse the existing CMS error token and inline issue class; the compact clickable summary retains its current navigation behavior.

Final TypeScript and whitespace checks passed after the component and CSS changes. The isolated Chrome smoke passed the four Review cards at 1280px, their displayed invoice/customer/event/billing draft values, and each Edit target. Navigating among cards preserved customer, event and billing draft values. No Review-related page runtime error was observed. The first assertion identified missing invoice-number and specific card headings; these labels were corrected and the final Review smoke passed. PDF viewer, billing validation/timing and PARATAXIS spacing, plus TERANG equipment controls and spacing also passed in the same disposable run. Physical mobile acceptance and deployment gates remain pending, and previous QC results above remain preserved.

### Final visual correction follow-up

Chrome visual inspection at 1280 × 900 identified that the earlier CSS targeted a section-bar structure no longer present in the rendered JSX. The current PARATAXIS markup uses separate divider, controls heading and title label elements. Scoped CSS now lays these out as items, Add Item, one divider, right-aligned controls, then full-width title; the visible numbered section heading is removed while section identity and existing handlers remain intact. Validation border weight is reduced and helper spacing remains directly associated with inputs. Review field labels and values now occupy separate visual lines, with individual contact and event metadata, wrapping constraints, and the four-card heading hierarchy.

Direct visual evidence from disposable Chrome fixtures: [PARATAXIS billing](../qa-screenshots/R07-FQC/owner-visual-final/parataxis-billing-1280.png), [Review cards](../qa-screenshots/R07-FQC/owner-visual-final/review-cards-1280.png), and [validation feedback](../qa-screenshots/R07-FQC/owner-visual-final/validation-1280.png). Inspection confirmed no label/value concatenation, stable card alignment, readable line items, a single section divider, and right-aligned section actions. Focused browser smoke passed section spacing, validation summary and navigation, all four Review cards and their Edit targets, draft retention, and the prior viewer/equipment checks. TypeScript and `git diff --check` passed. No full regression or production build was run. Physical mobile acceptance and deployment gates remain pending.

### Owner browser discrepancy investigation

**Investigation result: prior PASS evidence did not verify the owner’s live local application. No implementation changes were made during this investigation.** The previous Playwright harness copies `app`, `components` and the rest of the source into a new `%TEMP%\terang-content-test-*\project` directory, allocates a random loopback port, starts a separate Next dev server there, and stops/removes that app after the run. The saved screenshots and computed views therefore demonstrate the disposable harness copy only; they do not establish what the owner’s browser is rendering.

Current source wiring is present: `app/cms/layout.tsx` imports `./invoice-workspace.css`, and the active invoice form is `InvoiceForm` from `components/cms/invoice-form.tsx`, rendered through `components/cms/invoices.tsx`. Validation uses `.cms-field-issue`; PARATAXIS markup now has `.cms-invoice-section-divider` and `.cms-invoice-section-heading`; Review uses `.invoice-review-card`. Some earlier CSS declarations targeted `.cms-invoice-section-bar`, which is absent from the current PARATAXIS JSX, and were ineffective. The later selectors for divider, heading and cards match current source. This explains why the first layout rules could pass structural smoke assertions without validating the rendered arrangement; the later disposable screenshot shows those newer rules taking effect in that copy.

At investigation time, Windows process and socket inspection found Edge processes but no Node process and no listening application port on the usual local web ports (3000, 3001, 3002, 4173, 5000, 8000, 8080). Edge exposed no window title, and the available session did not provide a Computer Use browser inspection tool. Therefore the owner’s exact open URL/route, loaded asset URLs, and computed styles could not be read from that browser. There is no evidence to label this as a cache problem or to identify a CSS override in the owner’s page. The smallest next diagnostic is to inspect the actual browser URL and identify the process/port serving it, then compare that server’s loaded `invoice-workspace.css` and component build with this worktree before any further styling change.
