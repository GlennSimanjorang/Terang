# TERANG Invoice Management — R00 implementation audit

## 1. Executive summary

Static source review against the simplified workflow in [refinement v2](2026-12-25-invoice-refinement.md), with [prior UI review](invoice-ui-review.md) as background. **Verified** means visible in code. **Risk** describes a possible outcome requiring reproduction. No database inspection, browser session, generated document comparison, builds or tests. Severity reflects potential operational impact.

- **High · verified defect** — The CMS routes the next-number lookup to invoice detail. Both create forms can show hardcoded examples even when the actual sequence differs. Blank submission still uses the server allocator.
- **High · verified behavior** — Settings can overwrite a newer counter. Historical downloads resolve current media and can change after issuance.
- **High · risk** — Concurrent edits can lose changes or combine children from two submissions. Repeated automatic creates can produce distinct invoices for one intent.
- **Medium · verified limitation** — Shared totals and formatting feed two independent layout engines. Long documents can have different page counts. PARATAXIS supports section headings and individual line prices only.

## 2. Current architecture

The protected CMS module selects history, form, detail or settings. React state feeds a live document model. Save passes through the CMS dispatcher, admin guard, strict Zod input and Prisma service. Create issues immediately. Detail returns a formatted preview model. PDF GET rebuilds that model from the record and streams a newly rendered PDFKit document.

In `prisma/schema.prisma`, Issuer owns BankAccount and InvoiceSequence rows and references Media. Invoice references issuer, bank, creator and optional legacy Customer. New records copy manual customer fields and leave customerId null. Ordered InvoiceSection → InvoiceItem and InvoiceSpecItem belong to the invoice. Issuer and bank deletion are restricted, media references can become null. The template key is unique. Inference prefers explicit keys, then legacy issuer identity, with PARATAXIS as fallback.

Under `prisma/migrations/`, inspect the following migration.sql files in order. `20261214000000_invoices` establishes relations and numbering, `20261216000000_invoice_quantity_decimal` changes quantities, `20261219010000_invoice_logo_size` adds sizing, `20261225000000_invoice_refinement_v2` adds template identity, manual customer backfill and specifications, and `20261225010000_invoice_templates_and_optional_due_date` updates issuers and permits null due dates. Applied database state is unverified.

## 3. Relevant files and entry points

| Path | Responsibility |
|---|---|
| `app/cms/(protected)/[module]/page.tsx` | Admin redirect guard. `/cms/invoices`, `?new=1`, `?id=…`, additional `&edit=1`, `?tab=settings` or legacy issuers tab |
| `components/cms/invoices.tsx`, `invoice-form.tsx` | InvoiceList, InvoiceTable, InvoiceDetail, InvoiceForm, submit, RupiahInput, local effects, undo and dirty state |
| `components/cms/invoice-masters.tsx`, `invoice-preview.tsx` | InvoiceNavTabs, InvoiceSettingsPage, TemplateSettingsCard, InvoicePreview and template branches |
| `components/cms/core.tsx`, `app/cms/invoice-workspace.css` | api, useLanguage, useToast, useConfirm, workspace and document styles |
| `app/api/cms/[...path]/route.ts` | Maps CMS paths to handlers under `app/api/v1/admin/`. Check this mapping independently of Next route discovery |
| `lib/server/invoices.ts` | listInvoices, getInvoiceRecord, invoiceDto, createInvoice, updateInvoice, deleteInvoice, transactions, snapshots and sequencing |
| `lib/server/invoice-{schemas,masters,templates,math,format}.ts` | invoiceInputSchema, issuerSettingsUpdateSchema, sequenceUpdateSchema, issuerDto, inferTemplateKey, theme/assets/terms, arithmetic and IDR/date helpers |
| `lib/server/invoice-pdf-model.ts`, `lib/server/invoice-pdf.ts` | buildInvoicePdfModel, renderInvoicePdf, renderTerangPdf, renderParataxisPdf |

Route paths below are relative to `/api/v1/admin`, each implemented by its directory's `route.ts`. Active invoice handlers use requireRole with admin, including direct PDF and preview-number requests.

- GET/POST `invoices`, GET/PUT/DELETE `invoices/[id]`, GET `invoices/next-number?issuerId=…&issueDate=…`, GET `invoices/[id]/pdf` (inline or `?download=1`, no-store). Legacy issue/pay/void POST handlers return 410.
- GET `issuers`, PUT `issuers/[id]` for issuer and primary bank settings, GET/PUT `issuers/[id]/sequence`. Related `bank-accounts` handlers remain. Customer routes return 410. Fixed template cards use issuer records. Media references come from the issuer. Settings expose text, bank and numbering controls.
- `scripts/invoice-math.test.mjs` covers rounding, dates, limits and both number styles. `scripts/invoice-pdf-model.test.mjs` exercises fixtures, snapshots, decimals, tax suppression, grouped specs and missing due dates. `scripts/invoice-regression.mjs` includes database writes and legacy draft assumptions. These checks alone cannot establish CMS dispatcher behavior or visual parity.

## 4. Invoice numbering root cause

1. **Configuration.** TemplateSettingsCard reads sequenceDto's lastNumber + 1, default 1. TERANG uses year 0 continuously and prefix Inv plus unpadded digits. PARATAXIS uses the browser year in settings, issue year at creation, prefix INV and at least four digits. Prefix is issuer-configurable. Example text uses local inputs without collision checks.
2. **Verified defect.** InvoiceForm starts with an empty controlled value. Its effect calls `admin/invoices/next-number` on issuer/date changes through core.api under `/api/cms/`. The dispatcher has no explicit next-number entry. Its single-segment invoice regex binds id = next-number. A missing record yields 404. The effect swallows errors. The placeholder then literally reads `Inv112` or `INV/2026/0001`. The helper shows an ellipsis and live model uses AUTO unless a number is supplied. The separate v1 handler calls getNextInvoiceNumberPreview, which scans for a free number without reserving it.
3. **Save.** submit omits blank numbers. createInvoice calls allocateInvoiceNumber inside invoiceTransaction (ReadCommitted). Insert-if-absent and SELECT FOR UPDATE serialize the issuer/year row. Starting at lastNumber + 1, formatInvoiceNumber skips occupied strings. A trimmed manual value is custom, rejects an existing issuer/number and advances only for a higher matching sequenceFromNumber result. Counter and invoice commit together. Prisma's issuer/number unique constraint backs the check, with P2002 mapped to conflict.
4. **After save.** Edit displays the existing number and omits overrides. updateInvoice preserves it even across issue-year changes. History, saved preview and PDF use the stored string (TERANG Ref, PARATAXIS NO.). Missing legacy numbers can display DRAFT. Delete leaves the counter in place.

**Interpretation.** Inv1 is consistent with a free first slot. Inv112 in the empty field is a misleading placeholder, independent of saved data. PARATAXIS can coincide with its example by chance. A typed Inv112 would be a custom request. The exact observed session and current counters require runtime evidence.

**High · verified settings defect.** The sequence read starts at 1 and silently catches failures. Saving issuer settings then separately PUTs nextNumber − 1 via unconditional upsert, even for an untouched counter. A failed read, stale tab or intervening create can reset progress. Existing Inv1 with reset next = 1 still previews Inv1 in settings while allocation skips it. Partial settings success and reuse of deleted numbers after reset or manual entry are possible.

## 5. TERANG findings

PDF coordinates below are fixed A4 points from `invoice-pdf.ts`. Content comes from section 7 unless marked fixed.

- **Branding.** Real raster images via PDFKit image and browser MediaThumbnail/img. The PDF route reads issuer uploads through readUpload. TERANG falls back to `public/assets/invoice/terang/logo.png` and `signature.png`. Logo fits 185 × 18 at (54,36), with issuer text fallback. Signature fits 115 × 80 at x438, normally y583, below city and long issue date, above signatory. Decode failure can leave it blank. CSS caps the same numeric sizes in pixels. Optional footer image fits 485 × 16 at (54,798). Date and page counter are drawn on buffered pages.
- **Header.** White, blue #0070C0 and black. Fixed coordinates vary by block. Display title 15.5 pt at y70, subsequent titles 11.5 at y66. Right reference/date/due 9.5. From/To x55/305 at y155, widths 230/258, headings 11 bold, names 10–10.5 bold, details 9.5 with address line gap 1.5. Owner and recipient names uppercase. Event, venue and date use separate uppercase underlined Helvetica BoldOblique 10 lines.
- **Pricing.** Sections flatten in order. Description, quantity with unit, frequency with unit, price and amount start at x29/225/285/345/450 with widths 196/60/60/105/116. Blue header 10.5 bold, secondary 7, rows 9.5 with bold amounts, total 10. Shared arithmetic, zero discount and tax. Payment shows bank, account, holder and contact details.
- **Flow.** Measured description rows break near y768. Payment reserves 160 pt, yet signature normally starts at y560. **Medium risk** of overlap when the table ends between 560 and 608. Equipment groups by category with measured rows and continuation pages, including an empty-spec branch. Fixed ten-section terms in `invoice-templates.ts` use 10 pt bold headings and regular body, measured line heights, bottom 779. Tax language persists in terms. Browser preview uses three fixed page shells. Long content needs comparison.

## 6. PARATAXIS findings

- A4, 40 pt margin. Uploaded logo fits issuer/invoice dimensions at (40,40), fallback issuer name 16. Right metadata uses DOC / code / INV, number and short date at offsets 0/14/28 in mono 8.5 and bold 10. Outlined display title 48 at y96. Two columns at y166 show Bill to and Project (9 pt labels, 11 bold names, 9 details). Venue and Indonesian short-month event date join with a space.
- Section titles span the description region. Columns start at offsets 6/34/220/258/302/348/429 for number, description, quantity, unit, frequency with suffix, price and amount. Global presence controls quantity/unit/frequency. Unit price appears when quantity or frequency exists anywhere. Header 8.5 bold, lines 9, total 13 bold. Each row owns its price. A multiline description or a single package row is possible. Separate descriptions cannot share one price or vertically merged amount. Zero-priced siblings remain independent rows.
- Subtotal, positive fixed discount and total precede notes and bank instructions, optional phone and due date. Uploaded signature fits 120 × 70 at payment top + 8. Footer media takes precedence over issuer tagline (8.5 bold centered fallback), with uppercase website at right. Accent and paper come from model settings. Measured rows and repeated table headers use page height minus 96. Payment and footer occupy the closing area. **Medium risk** for tall logos crossing the title at +56, long notes, wrapped account details and oversized single rows.

## 7. Template-specific field inventory

Labels are abbreviated English equivalents. Both = TERANG and PARATAXIS. Output applies to **both PDF and preview** unless qualified. Required marked *, other inputs optional. Unmarked calculation impact is none. Storage defaults to Invoice for manual fields, Issuer for settings. Text limits are trimmed characters. Sources are the schemas, form, settings card, buildPreparedLinesAndTotals and renderers above.

| Manual label / field | Storage and validation | Output / calculation |
|---|---|---|
| Template* issuerId | issuerId, nonempty active issuer with bank on create | Both, selects layout and rules |
| Invoice number | number, numberIsCustom, auto or ≤60 without controls, create only | Both |
| Invoice date* / due date | issueDate / dueDate, valid ISO dates, due ≥ issue | Both, issue determines P year, due in T header or P payment |
| Customer* / PIC / address / phone | customerName 160, customerPic 100, customerAddress 500, customerPhone 40, also snapshot billTo | Both |
| Event* / venue / event date | projectName 160, projectVenue 160, projectDate ISO | Both |
| Section title* | InvoiceSection.title 80, 1–20 sections, form supplies EQUIPMENT if blank | P only, hidden T |
| Description* | InvoiceItem.description 1000, ≥1 per section, ≤200 overall | Both |
| Quantity / frequency | InvoiceItem.quantity / freq, 0.01–100000, ≤2 decimals | Both multiply, blank factors = 1 |
| Unit / frequency unit | InvoiceItem.unit / freqUnit 20 each | Both, conditional |
| Unit price* | InvoiceItem.unitPrice, integer IDR 0–10¹², form blank maps to zero | Both, conditional P display, multiplies |
| Line amount / subtotal / total | Derived InvoiceItem.amount, subtotal, total, safe nonnegative whole IDR | Both line and total, P separate subtotal |
| Discount | discountAmount, integer 0–10¹², ≤subtotal | P subtracts, T forced zero |
| Equipment category* / name* | InvoiceSpecItem.category 80 / name 200, 0–300 rows | T only, grouped, excluded from totals |
| Equipment quantity / unit / frequency / frequency unit | InvoiceSpecItem.quantity, unit, freq, freqUnit, same decimal and 20-character limits | T only, informational |
| Notes | notes 1000 | P only, T can store invisible notes |
| Logo / footer widths and heights | logoWidth, footerWidth 40–340, logoHeight 16–120, footerHeight 16–80 integer pt | P preview resize and PDF fit, T fixed |

Settings below use issuerSettingsUpdateSchema and sequenceUpdateSchema. Issuer updates are partial. Required markers denote nonempty values when submitted as a group. None changes line arithmetic.

| Settings label / storage | Validation or source | Output |
|---|---|---|
| Business name* / document code / template | name 120, docCode and templateKey from master | T name, P fallback name and code, both select template |
| Owner / address / email | ownerName 120, address 500, email valid ≤160 | T |
| Contact / phone / contact email | contactName 120, contactPhone 40, contactEmail valid ≤160 | T all, P phone |
| Signatory / city | signatoryName 120, signatoryCity 80 | T |
| Tagline / website | tagline 160, website 120 plain text | P footer fallback / site |
| Bank* / account number* / holder* | BankAccount.bankName 60, accountNumber 40, accountName 100, primary account required for create | Both |
| Prefix* / next number* | numberPrefix 1–16 letters, digits, underscore or hyphen, InvoiceSequence.lastNumber + 1 in 1–999999999, year 0–2100 | Both via assigned number |
| Default terms days | defaultTermsDays integer 0–365 | No direct output, form initializes due blank |
| Logo / signature / footer | logoMediaId, signatureMediaId, footerMediaId nullable Media links, PDF accepts PNG/JPEG | Both conditional, T static fallbacks, P footer supersedes tagline |
| Colors / default asset sizes | accentColor, paperColor and size defaults from master/theme, outside settings text schema | P with overrides, T fixed |
| Terms / page dates / page number | Fixed terms constant, derived issue date and page index, no extra storage | T |

Review hidden section titles, T notes, overlapping owner/contact/signatory inputs, duplicated phone output, terms days, size overrides and legacy tax/customer columns after sample review. New saves set taxAmount to zero. Stored legacy totals may include invisible tax.

## 8. CMS UI/UX

Static observations and proposed checks only. **Medium** for workflow friction, **low** for polish.

- History uses CMS buttons, 280 ms debounced search, template filter, 20-row pagination and preview/edit/download/delete actions. Preserve shared confirmation, loading, retry and filtered empty states. Check action wrapping and horizontal scrolling with long custom numbers. Errors gated on missing items can leave stale rows visible after refresh failure.
- Create/edit share template, dates, manual parties, event, nested section/item controls, optional specs, notes and totals. Reordering, undo, Rupiah input, field errors and discard confirmation help. Repeated bordered groups and wide numeric controls increase scanning and tab distance. Prioritize field-error focus for nested rows, visible save/cancel near totals and clearer section spacing. Detail repeats summary and item tables beside preview. Check space before changing shared CMS styles.
- Settings cards mix identity, payment and sequence saves. Surface sequence load failures and distinguish saved state from examples. Indonesian/English translation helpers coexist with literal color labels, Indonesian validation and fixed document copy. Keep CMS localization separate from printed wording.
- CSS uses a sticky scrolling preview capped at viewport height minus 104px, with 380px form-side preview minimum and 500px detail preview minimum in split layouts. Responsive rules at 1480/1200/820/560 plus later overrides collapse grids. Detail can hide preview on narrow screens. Verify tablet widths, sticky offsets, item grids, table scroll, preview scaling and save/cancel reachability with a mobile keyboard. Actual clipping and touch usability remain unverified.

## 9. Preview and PDF consistency

**Verified.** InvoiceForm builds a draft with safe fallback values and shared lineAmount/invoiceTotals. Saved detail and PDF use buildInvoicePdfModel with stored amounts. Dates use DD/MM/YYYY and Indonesian month labels, decimals use comma formatting. Incomplete rows, AUTO, fallback section titles, missing bank placeholders and invalid totals can differ before save.

InvoicePreview renders HTML/CSS. PDFKit measures text in points and adds pages independently. Both target Syne ExtraBold, DM Sans regular/bold and JetBrains Mono via separate public and server font trees (see `assets/fonts/invoice/README.md`). PDF has Helvetica/Courier fallbacks and explicit Helvetica variants. CSS uses pixel sizing and line heights such as 1.2/1.35. Browser media decoding and PDF upload reads differ. Equal font files, deployed assets and identical wrapping remain unverified.

**High · historical consistency.** buildSnapshot preserves issuer text, payment, billTo, theme and dimensions in issuedSnapshot. Edit refreshes billTo and preserves existing issuer/payment. Direct customer columns and invoice dimensions take precedence. Missing snapshot data can fall back to current relations. Live issuer media IDs, static files, fonts, terms and renderer code can change regenerated documents. Invoice summaries also use current issuer identity. A snapshot alone cannot guarantee identical historical downloads.

## 10. Data integrity and regression risks

| Severity / evidence | Finding and consequence |
|---|---|
| High · risk | ReadCommitted updateInvoice deletes and recreates sections/specs without a version predicate or initial parent lock. Overlapping deletes can miss newly inserted rows, leaving duplicated lines with one writer's totals. Stale saves can overwrite edits. |
| High · risk | Pending-submit UI and unique numbers cannot deduplicate repeated blank-number POSTs. A retry after a lost response can create another issued invoice. |
| High · verified | deleteInvoice permanently removes the parent and cascades through items/specs after UI confirmation. No number tombstone. Counter reset and manual reuse require policy clarification. |
| Medium · verified | Decimal(12,2) factors convert to hundredths. BigInt multiplication rounds half-up per line to whole rupiah, with safe integer checks and BigInt storage. Strict Zod and server recomputation protect totals. Editing legacy data can recalculate away old tax or T discounts. |
| Medium · risk | resolveIssuerAndBank can fall back to the first archived account when all are archived. Confirm behavior before relying on payment defaults. |
| Medium · risk | Custom number text feeds Content-Disposition after slash replacement. Test Unicode, quotes and header compatibility. Admin checks protect PDF responses. Public static TERANG images have independent URLs. |
| Medium · risk | CMS dispatcher, shared media storage, auth and global CMS selectors affect other modules. Keep future changes scoped and verify direct and CMS routes separately. |

## 11. Recommended refinement order

1. After approval, start with CMS next-number routing and explicit unavailable/loading states. Check blank versus manual save, occupied candidates, both templates, year changes, stale settings, concurrent create/edit, retries and delete. Preserve the server allocator.
2. Compare supplied originals and matching exports at A4 scale. Record page count, image bounds, text baselines, row wrapping and totals for identical inputs. Include long descriptions, missing optional values and overflow. Use the existing PDF renderer as the visual reference for saved preview, potentially displaying its authenticated inline output. Keep draft calculations shared.
3. Resolve historical fidelity and pricing semantics before changing persistence. Then prioritize scoped form, history and responsive adjustments. Reuse existing components, sections and template branches.

## 12. Pending evidence and decisions

- Obtain original samples and corresponding generated PDFs for both issuers. Confirm artwork, signature, typography, dates, terminology, terms, footer, page breaks and required visible fields.
- Confirm whether PARATAXIS examples represent one priced description with multiple lines or independently recorded items sharing a package amount. Confirm tagline precedence and TERANG notes/spec expectations.
- Confirm intended counter reset and deleted-number reuse policy, edit-date behavior across years and historical asset fidelity. Check actual sequence rows and request responses only in a separately authorized runtime review. No field removals or schema decisions at R00.
