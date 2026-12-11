# TERANG CMS — Direct Implementation

Build the functional CMS in the TERANG Next.js application. The 17 finalized requirements below govern implementation. The existing website and TERANG design system provide the visual reference. Endpoint details and deployment instructions are maintained in [API_CONTRACT.md](API_CONTRACT.md) and [BACKEND.md](BACKEND.md).

| Stage | Deliverable |
|---|---|
| A | Protected CMS routes, reusable UI components, responsive shell, bilingual navigation and role-aware actions. |
| B | Login, reset, invitation, session restoration and coordinated renewal, account and logout. |
| C | Dashboard derived from live content and publication status. |
| D | Media library, upload progress, search, pagination, details and reusable picker. |
| E | Section cards, localized forms, draft workflow, version history and conflict recovery. |
| F | Collection CRUD, table/grid, visibility, approvals and accessible reorder. |
| G | Actual landing-page draft preview, locale publication and viewport controls. |
| H | SEO, website settings and user administration. |

Verify each stage against actual endpoints. Use browser tests across desktop, tablet and mobile, with keyboard, contrast and reduced-motion checks. Exercise destructive workflows only with isolated test data. The owner approved BA-01, BA-02 and BA-03 for implementation and isolated migration testing. Deployment to an existing database requires separate authorization.

# Phase 02.1 — Requirements & Information Architecture

Status: COMPLETED

## 2.1.1 Core Principles

- Professional and intuitive user experience.
- Consistent with TERANG's existing brand identity.
- Accessible to non-technical users.
- Content-focused rather than developer-focused.
- Preserve the existing landing page design.
- Avoid unnecessary features and visual complexity.
- Reusable and maintainable UI components.
- Follow the existing backend API contract.
- Enforce role-based access control.
- Support bilingual content and interface.

## 2.1.2 Finalized Requirements

| ID | Requirement | Final Decision |
|---|---|---|
| REQ-01 | Art Direction | Dark Studio |
| REQ-02 | Brand Accent | Electric Yellow |
| REQ-03 | Design Foundation | Existing TERANG Design System |
| REQ-04 | Page Content Editor | Section Cards + Traditional Form |
| REQ-05 | Bilingual Content Editing | Language Tabs ID / EN |
| REQ-06 | Website Preview | Integrated Preview |
| REQ-07 | Collection Management | Hybrid Table & Grid |
| REQ-08 | Media Picker | Right-side Drawer |
| REQ-09 | Role-based Navigation | Hide Restricted Menus |
| REQ-10 | Dashboard | Content Summary + Quick Actions |
| REQ-11 | Sidebar | Grouped & Collapsible |
| REQ-12 | Responsive Behavior | Desktop-first Responsive |
| REQ-13 | CMS Interface Language | Bilingual ID / EN |
| REQ-14 | Hero Typography | Editable Text, Fixed Layout |
| REQ-15 | Service Card Images | Editable through CMS |
| REQ-16 | Testimonials | CMS Management Only |
| REQ-17 | Media Filename | Preserve Original Filename |

All 17 primary requirements have been finalized.

## 2.1.3 Visual Direction

### Dark Studio

The CMS uses a dark visual direction inspired by TERANG's
existing creative and industrial brand identity.

Design characteristics:

- Dark workspace.
- Deep black navigation.
- Electric Yellow as the primary accent.
- Neutral dark surfaces.
- Subtle borders.
- Minimal shadows.
- Clear visual hierarchy.
- Consistent spacing.
- Professional editorial typography.
- Restrained use of accent colors.
- No excessive gradients or glow effects.
- No unnecessary decorative elements.

### Brand Color Palette

| Token | Hex |
|---|---|
| brand/electric-yellow | #E6F000 |
| brand/ivory | #F4F2ED |
| brand/industrial-grey | #777777 |
| brand/deep-black | #111111 |
| brand/black | #080808 |

### Proposed CMS Color Extensions

| Token | Hex | Purpose |
|---|---|---|
| cms/surface | #1C1C1C | Cards, panels, dialogs |
| cms/surface-active | #272727 | Hover and active surfaces |
| cms/border | #363636 | Borders and separators |
| cms/text-secondary | #AAAAAA | Secondary text |

CMS-specific tokens remain subject to accessibility
and contrast validation during Phase 02.3.

### Accent Usage

Electric Yellow should primarily be used for:

- Primary actions.
- Active navigation indicators.
- Selected items.
- Input focus states.
- Active language tabs.
- Important interactive controls.

Success, warning, error, and informational states
must use dedicated semantic colors.

## 2.1.4 Existing Design System

Use the existing TERANG design system as a visual reference for implemented CMS components.

Figma reference:

https://www.figma.com/design/iN7Td00ySoyLRqh7IBxe5R/Tera?node-id=9-916

Reuse and adapt:

- Brand colors.
- Typography foundations.
- Responsive typography.
- Spacing system.
- Grid system.
- Button foundations.
- Graphic language.
- Image treatment.
- Navigation foundations.

Do not recreate the brand design system from scratch.

CMS-specific components are implemented and verified in the browser.

## 2.1.5 Information Architecture

Proposed navigation structure:

TERANG CMS
├── Overview
│
├── WEBSITE
│   ├── Page Content
│   ├── Services
│   ├── Selected Projects
│   ├── Project Gallery
│   ├── Clients & Trust
│   └── Testimonials
│
├── ASSETS
│   └── Media Library
│
├── CONFIGURATION
│   ├── SEO
│   ├── Website Settings
│   └── User Management
│
├── View Website
├── Interface Language
│   ├── Indonesian
│   └── English
│
└── My Account
    ├── Account Information
    ├── Change Password
    └── Logout

### Sidebar Behavior

- Grouped navigation by functional category.
- Expanded sidebar by default on desktop.
- Collapsible icon-only sidebar.
- Tooltips when collapsed.
- Active route indication.
- Restricted menus are hidden.
- Mobile navigation uses an overlay drawer.
- Sidebar collapse must not disrupt the workspace.

Proposed enhancement:

- Persist sidebar preference between sessions.

## 2.1.6 Dashboard Overview

Selected approach:

Content Summary + Quick Actions.

### Content Summary

Display relevant content counts:

- Total services.
- Total selected projects.
- Total gallery items.
- Total media assets.

Counts must be derived from actual backend data.

### Website Content

Provide shortcuts to frequently edited sections.

Examples:

- Hero.
- Introduction.
- Capabilities.
- Contact CTA.
- Footer.

### Publication Status

Display separate static content publication states for:

- Indonesian content.
- English content.

Clearly distinguish published content from unpublished
draft changes.

### Quick Actions

- Edit website content.
- Add project.
- Upload media.
- Manage gallery.
- View website.

Only display actions permitted for the current user.

### Excluded Dashboard Features

- Revenue analytics.
- Visitor analytics.
- Traffic charts.
- Unrelated business metrics.
- Artificial or hardcoded statistics.

## 2.1.7 Page Content Management

Selected approach:

Section Cards + Traditional Form Editor.

### Section Overview

Display editable website sections using visual cards.

Each card may contain:

- Section name.
- Section thumbnail or visual representation.
- Short description.
- Edit action.

### Editable Sections

- Navigation.
- Hero.
- Introduction.
- Services section content.
- Selected Projects section content.
- Capabilities.
- Why TERANG.
- Clients & Trust section content.
- Project Gallery section content.
- Contact CTA.
- Footer.

Static section content and collection items must be
managed separately according to backend ownership.

SEO content is managed through the dedicated SEO module.

Settings-derived values must not be duplicated as
independent editable fields.

### Form Editor

- Section navigation.
- Structured input fields.
- Language tabs.
- Media picker integration.
- Field validation.
- Unsaved changes protection.
- Save draft action.
- Integrated preview.
- Publish action.
- Version history access.
- Restore functionality.

### Content Editing Boundaries

Users may modify supported content values but cannot modify:

- Section layout.
- CSS styling.
- Typography styling.
- Animation configuration.
- Section positioning.
- Website component structure.

The CMS is not a visual page builder.

## 2.1.8 Bilingual Content Management

Supported content languages:

- Indonesian (ID).
- English (EN).

### Language Tabs

Use language tabs rather than side-by-side forms.

Behavior:

- Clearly indicate the active content language.
- Preserve unsaved input when switching languages.
- Validate content according to the relevant schema.
- Preview the selected language.
- Show publication status per locale.

### Static Content

- Separate drafts per locale.
- Separate publication per locale.
- Separate version history per locale.

Publishing static content applies to the entire selected
locale, not only the currently opened section.

### Collection Content

- Provide language tabs for localized fields.
- Preserve both language values within the editor.
- Submit required translations according to the API contract.
- Do not introduce independent locale publication states
  unless supported by the backend.

### CMS Interface Language

The CMS interface itself must also support:

- Indonesian.
- English.

Translate:

- Navigation labels.
- Buttons.
- Form labels.
- Validation messages.
- Confirmation dialogs.
- Toast notifications.
- Empty states.
- Error states.
- Authentication screens.

Interface language must remain independent from the
content language currently being edited.

## 2.1.9 Integrated Preview

Selected approach:

Preview inside the CMS workspace.

### Preview Requirements

- Display the actual landing page.
- Preview saved draft content.
- Follow the selected content locale.
- Use authorized backend preview mechanisms.
- Refresh after successful draft saves.
- Preserve the existing website layout and animations.
- Do not expose unpublished content to public visitors.
- Clearly indicate preview mode.
- Handle expired or invalid preview authorization.

### Proposed Viewport Controls

- Desktop.
- Tablet.
- Mobile.

### Responsive Preview

Desktop:

- Form editor and preview displayed side by side.

Tablet:

- Compact or switchable preview layout.

Mobile:

- Fullscreen preview within the CMS.

### Preview Boundaries

- Preview is not a visual page builder.
- Preview does not modify published content.
- Unsaved form values are not automatically reflected.
- Real-time preview before saving is outside the initial scope.

## 2.1.10 Publication & Version Management

### Static Content Workflow

Edit Content
    ↓
Save Draft
    ↓
Integrated Preview
    ↓
Publish Confirmation
    ↓
Publish Selected Locale
    ↓
Website Content Updated

### Required Capabilities

- Save draft.
- Discard draft changes.
- Preview saved draft.
- Publish selected locale.
- Display publication status.
- Display version history.
- Restore a previous version into draft.
- Preview restored draft.
- Republish restored content.

### Concurrency Handling

Use the existing optimistic concurrency mechanism.

When a version conflict occurs:

- Do not silently overwrite newer content.
- Preserve the user's unsaved input where possible.
- Display a clear conflict message.
- Provide a safe recovery workflow.

### Publication Boundaries

Static content uses draft and publication workflows.

Collections and website settings follow their existing
backend visibility and immediate-update behavior.

Do not imply that every CMS module supports drafts.

## 2.1.11 Collection Management

Selected approach:

Hybrid Table & Grid.

| Collection | Default View |
|---|---|
| Services | Table |
| Selected Projects | Table |
| Project Gallery | Grid |
| Clients & Trust | Grid |
| Testimonials | Table (proposed) |

### Shared Capabilities

Where supported by the backend:

- Create.
- Edit.
- Delete.
- Search.
- Filter.
- Reorder.
- Publish.
- Unpublish.
- Empty states.
- Loading states.
- Error states.
- Confirmation dialogs.

Deletion is restricted to authorized administrators.

Search, filtering, and pagination must follow actual
endpoint capabilities or use an appropriate client-side
strategy for bounded datasets.

### Reordering

- Drag-and-drop ordering.
- Visible drag handles.
- Clear visual feedback.
- Accessible alternative ordering controls.
- Submit the complete ordered ID list where practical.
- Handle failed reorder requests safely.

### Services

- Manage localized service content.
- Manage service images.
- Manage display order.
- Manage publication status.

### Selected Projects

- Manage localized project content.
- Manage project images.
- Manage featured status.
- Manage display order.
- Manage publication status.

### Project Gallery

- Manage gallery images.
- Manage localized metadata where supported.
- Display image thumbnails.
- Manage display order.
- Manage publication status.

### Clients & Trust

- Manage client information.
- Manage client logos.
- Manage display order.
- Manage publication status.
- Support administrator approval.

### Testimonials

- Manage testimonial content.
- Manage publication status.
- Support administrator approval.
- Manage display order.

Testimonials are managed through the CMS only.

Do not add a testimonial section to the public landing
page during the initial implementation.

The CMS must clearly communicate that testimonials
are not currently rendered on the website.

## 2.1.12 Media Management

### Media Library

Default view: Grid.

Required capabilities:

- Upload images.
- Multiple image uploads.
- Search media.
- Filter by folder.
- View image thumbnails.
- View media details.
- Copy image URL.
- Reuse existing images.
- Select images from content editors.
- Replace content image references.
- Delete unused images.
- Display upload progress.
- Handle upload failures.

### Media Picker

Selected approach:

Right-side Drawer.

Behavior:

- Opens from the right side.
- Smooth slide transition.
- Retains the current editor context.
- Displays searchable media thumbnails.
- Supports folder filtering.
- Supports uploading new media.
- Clearly indicates selected media.
- Requires explicit selection confirmation.
- Returns the selected media to the current form.
- Supports cancellation without modifying the form.

On mobile, the picker may use a fullscreen drawer.

### Media Details

Display available metadata:

- Original filename.
- File type.
- File size.
- Image dimensions.
- Folder.
- Upload date.
- Public URL.

### Original Filename

Preserve the original filename for:

- Display purposes.
- Search.
- Media identification.

Physical storage filenames must continue to use safe,
system-generated identifiers.

Original filenames must not be used directly as
filesystem paths.

### Upload Constraints

Follow the existing backend upload restrictions,
including supported image formats, size limits,
image validation, and dimension limits.

Multiple uploads may use separate upload requests
with individual progress and failure handling.

### Media Deletion

- Administrator-only deletion.
- Confirmation required.
- Prevent deletion of referenced media.
- Display a meaningful message when media is in use.
- Do not bypass backend media integrity protection.

### Excluded Media Features

- Advanced image editing.
- Image cropping editor.
- Video management.
- Audio management.
- General-purpose file management.

## 2.1.13 Hero Typography Management

Hero typography content must be editable through the CMS.

Users may edit supported decorative headline text.

The following remain controlled by the existing website:

- Font family.
- Font size.
- Font weight.
- Text positioning.
- Line composition rules.
- Animation behavior.
- Responsive layout.
- Graphic treatment.

Define safe text-length and line constraints to prevent
content from breaking the existing hero composition.

Exact editable fields and validation rules must be
confirmed against the landing page implementation.

## 2.1.14 Service Image Management

Each service must support an editable image.

Requirements:

- Select existing media.
- Upload new media through the picker.
- Replace the assigned image.
- Preview the selected image.
- Preserve the existing service card layout.
- Protect referenced media from deletion.

The exact image field, folder strategy, and fallback
behavior require backend contract updates.

## 2.1.15 SEO Management

Provide a dedicated SEO management interface.

Supported fields must follow the finalized API contract.

Expected capabilities:

- Localized meta title.
- Localized meta description.
- Open Graph image selection.
- Character count indicators.
- Field validation.
- Search result preview.
- Social sharing preview.

SEO changes follow the existing static content draft
and publication mechanism.

Search and social previews are illustrative and do not
guarantee how external platforms display the website.

## 2.1.16 Website Settings

Manage supported global website configuration.

Examples:

- Contact information.
- WhatsApp configuration.
- Social media links.
- Other fields defined in the API contract.

Requirements:

- Administrator-only modification.
- Clear validation.
- Confirmation for significant changes.
- Clearly communicate immediate website updates.

Do not duplicate settings-derived values inside
localized static content forms.

## 2.1.17 User Roles & Permissions

Supported roles:

- Administrator.
- Editor.

| Capability | Admin | Editor |
|---|---|---|
| Access dashboard | Yes | Yes |
| Edit static content | Yes | Yes |
| Save draft | Yes | Yes |
| Preview content | Yes | Yes |
| Publish static content | Yes | Yes |
| Restore content version | Yes | Yes |
| Create collections | Yes | Yes |
| Edit collections | Yes | Yes |
| Reorder collections | Yes | Yes |
| Publish collections | Yes | Yes |
| Delete collections | Yes | No |
| Approve clients | Yes | No |
| Approve testimonials | Yes | No |
| View media | Yes | Yes |
| Upload media | Yes | Yes |
| Delete media | Yes | No |
| Manage SEO content | Yes | Yes |
| Modify website settings | Yes | No |
| Manage users | Yes | No |
| Manage own account | Yes | Yes |

### Role-based Navigation

Selected approach:

Hide Restricted Menus.

- Hide unauthorized navigation items.
- Hide unauthorized actions.
- Protect restricted frontend routes.
- Enforce authorization through the backend.
- Handle expired sessions and forbidden requests.

Frontend visibility is not a replacement for
backend authorization.

## 2.1.18 User Management

Administrator capabilities:

- View users.
- Search and paginate users.
- Invite users.
- Resend eligible invitations.
- Assign supported roles.
- Activate or deactivate eligible accounts.
- Manage account status.

Respect backend restrictions:

- Administrators cannot change their own role or status.
- The last active administrator must be protected.
- User deletion is not supported.
- Invitation and account status rules must be enforced.

## 2.1.19 Authentication & Account

Required screens and capabilities:

- Login.
- Forgot password.
- Reset password.
- Accept invitation.
- Account information.
- Change password.
- Logout.
- Logout from all sessions.

Authentication implementation must follow the
existing backend security contract.

The final session storage and refresh-token handling
architecture remains a technical implementation decision.

## 2.1.20 Responsive Behavior

Selected approach:

Desktop-first Responsive.

### Desktop

- Full grouped sidebar.
- Collapsible navigation.
- Full table and grid layouts.
- Multi-column forms where appropriate.
- Split-screen integrated preview.

### Tablet

- Compact or collapsed sidebar.
- Reduced grid columns.
- Responsive tables.
- Adapted form layout.
- Switchable preview where necessary.

### Mobile

- Hamburger navigation.
- Overlay sidebar.
- Single-column forms.
- Responsive collection views.
- Fullscreen media picker where appropriate.
- Fullscreen integrated preview.
- Accessible touch targets.
- Alternative reorder controls.

All essential CMS functionality must remain accessible
across supported screen sizes.

## 2.1.21 Backend Adjustment Requirements

The following finalized requirements extend the
previously stabilized backend capabilities.

### BA-01 — Editable Hero Typography

Potential changes:

- Static content schema.
- Content validation.
- Default content and seed data.
- Existing content compatibility.
- Publication validation.
- Landing page adapter.
- API contract.

### BA-02 — Editable Service Images

Potential changes:

- Prisma schema.
- Database migration.
- Service DTO.
- Service create and update validation.
- Media folder strategy.
- Media reference protection.
- Seed data.
- Landing page adapter.
- API contract.

### BA-03 — Original Media Filename

Potential changes:

- Prisma schema.
- Database migration.
- Upload handler.
- Filename sanitization.
- Media DTO.
- Media search query.
- Existing media compatibility.
- API contract.

Existing original filenames may not be recoverable.

Define an appropriate nullable value or fallback
display name for previously uploaded media.

### Backend Adjustment Policy

- Audit the current implementation before modifying it.
- Do not assume every potential schema change is required.
- Preserve existing published content.
- Preserve existing media references.
- Maintain backward compatibility where practical.
- Update API_CONTRACT.md and BACKEND.md.
- Add relevant regression tests.
- Do not modify development data unintentionally.
- Obtain approval before introducing migrations.

BA-01 adds two optional localized heading lines with legacy defaults. BA-02 and BA-03 share the additive migration `20261208000000_cms_service_and_media`. Existing services retain their fallback artwork and older media rows use their URL basename for display. The admin and public contracts are documented in API_CONTRACT.md.

## 2.1.22 Out of Scope

- Visual drag-and-drop page builder.
- Custom CSS editor.
- Dynamic website section creation.
- Arbitrary section layout changes.
- Custom animation editor.
- Plugin marketplace.
- Advanced visitor analytics.
- Revenue analytics.
- Multi-level editorial approval workflows.
- Advanced image editing.
- Video and audio management.
- Public testimonial section.
- Light mode for the initial CMS version.

## 2.1.23 Deliverables

- Protected application routes, responsive layouts and reusable controls.
- Bilingual content, collection, asset and administration screens connected to the backend.
- Live draft preview, version history, restore and locale-wide publication.
- A backward-compatible database migration for service images and original filenames.
- Repeatable backend, browser and public visual regression tests.

## 2.1.24 Acceptance Criteria

- Verify all 17 approved requirements using the running application and isolated data.
- Exercise both interface languages and content locales, role-restricted routes, responsive controls, recovery flows and public rendering.
- Check compatibility with existing content, media and service rows. Preserve published content and historical snapshots during migration.
- Pass TypeScript, ESLint, Prisma validation and generation, the production build, backend suites, CMS browser tests and landing visual regression before release sign-off.

---

## Implementation and acceptance

Stages A–H have working routes under `/cms`. The CMS session, public landing adapter and preview read the same database-backed services as the v1 API.

**Local acceptance — PASS.** All 17 approved requirements are implemented and verified against disposable PostgreSQL and real media in Edge. The full CMS browser suite passed, including password recovery through captured mail, invitation and access changes, locale-wide publication, preview expiration and renewal, fullscreen keyboard focus return, and media upload recovery. TypeScript, ESLint, Prisma validation and generation, the production build, five backend regression suites, and `git diff --check` passed. The approved BA-02/BA-03 migration passed an upgrade from populated legacy tables in the test database.

| Requirements | Application evidence |
|---|---|
| 01 Dark Studio, 02 Electric Yellow, 03 TERANG foundation | The rendered workspace uses the verified brand tokens, Manrope headings, DM Sans form typography and visible yellow focus rings. |
| 04 Section editor, 05 content locales, 06 integrated preview | Eleven section cards open structured forms. Browser tests save independent ID/EN drafts, recover from concurrent edits, preview saved data in the actual landing page and publish a locale. |
| 07 Table/grid, 08 media picker, 09 permissions | Services, projects and testimonials use tables. Gallery and clients use grids. Forms share the modal media drawer. Editor tests cover hidden actions and direct-route guards. |
| 10 Dashboard, 11 sidebar, 12 responsive layout, 13 bilingual UI | Browser checks compare the four dashboard counts to backend data, exercise sidebar and mobile keyboard navigation, and verify interface language persistence separately from content tabs. |
| 14 Hero, 15 service images, 16 testimonials, 17 media filenames | Browser and API tests cover legacy headings and restored versions, fixed title lines at four widths, public service image assignment and clearing, approval, testimonial exclusion from landing markup, Unicode filename search and protected deletion. |

The public visual reference is the pre-CMS landing page at Git commit `d20a974`. The comparison uses the same Edge renderer, font resources and approved illustrative client fixtures on both sides. It checks geometry and image differences in eleven sections for ID and EN at 1440, 1024, 768 and 390 px. The comparison passed for all eight layouts. It also checks the service dialog, marquee animation, gallery controls and horizontal overflow. An installation with no approved clients displays no client logos.

Acceptance covers the local integrated application with disposable PostgreSQL, captured mail deliveries, and real media files. Production mail delivery, reverse-proxy configuration, CDN invalidation, and deployment of the additive migration require environment-specific verification. Manual screen-reader and cross-browser certification remain outside the automated results.

### Editor field ownership

| Bagian | Field dan ownership |
|---|---|
| Navigasi | `navigation` label/menuHeading/openMenu/closeMenu/tagline/items{id,label}, `homeLabel`, `headerCta`, `language{label,switchTo}`. Pertahankan ID anchor yang digunakan website saat mengedit label. |
| Hero | `hero` eyebrow, bodyDesktop/bodyResponsive, workCta/contactCta, scrollCue, imageAlt, mediaLabel, annotationDesktop/Tablet/Mobile, captionDesktop/Responsive, imageMediaId/imageUrl. Judul disimpan pada headingLine1 dan headingLine2. |
| Introduction | `introduction` label, headingFirst/Second, bodyDesktop/Tablet/Mobile, capabilities, cta, annotation, captionResponsive, imageMediaId/imageUrl. |
| Services | `services` label, heading, bodyDesktop/bodyCompact, explore, detail{openDetails,whatWeDo,close}. Item milik modul Layanan. |
| Selected Projects | `selectedProjects` eyebrow, heading, viewAll. Item milik modul Proyek. |
| Capabilities | `capabilities` eyebrow, headingFirstLine/SecondLine, support, annotation, imageAlt, closing, stages[]{title,description}, imageMediaId/imageUrl. |
| Why TERANG | `whyTerang` eyebrow, heading, columns[]{category,title,description,metadata}. |
| Clients & Trust | `clientsTrust` eyebrow, heading, introduction, logosLabel, note. Logo dan testimonial milik koleksi. |
| Project Gallery | `projectGallery` eyebrow, heading, previous/next/close/placeholder. Item milik koleksi galeri. |
| Contact CTA | `contactCtaSection` imageCaption, eyebrow, headingLine1/2, description, annotation, imageMediaId/imageUrl. URL CTA berasal dari Settings. |
| Footer | `footer` navigationLabel/navigation[]{id?,label?}, contactTitle, socialLabel, copyright, tagline. Kontak dan link sosial berasal dari Settings. |
| SEO | `seo` title ≤60, description ≤160, ogTitle, ogDescription ≤160, ogImageMediaId/ogImageUrl, ogImageAlt. OG image ≥1200×630 jika dimensi diketahui; ikuti validasi publish untuk field wajib. |

| Koleksi | Struktur payload |
|---|---|
| Services | `translations.{id,en}` berisi title, descriptionDesktop, descriptionCompact, dan capabilities[] minimal satu. Satu mediaId nullable, order nonnegative, dan isPublished berlaku untuk kedua bahasa. |
| Projects | slug opsional lowercase alfanumerik/hyphen, mediaId nullable, isFeatured/isPublished/order. Terjemahan title/category/imageAlt wajib, annotation default kosong, description nullable/opsional. |
| Gallery | mediaId wajib pada create, objectPosition dengan grammar yang didukung, isPlaceholder/isPublished/order; terjemahan title, alt wajib dan description opsional. |
| Clients | name/mediaId/alt wajib, width integer positif default 120, order, isPublished, isApproved khusus admin. Shared. |
| Testimonials | quote/clientName/role/projectName wajib, order/isPublished, isApproved khusus admin. Shared. |

### Interaction decisions

- Keep local edits per content locale. Saving a section replaces its top-level object using the draft version as a precondition. A conflict offers reload and review while preserving local input. Restore creates a draft for review before locale-wide publication.
- Collection visibility takes effect on save for both languages. The reorder editor submits every ID in server order. The media drawer only assigns the selected image on confirmation. Uploading and assigning are separate operations.
- The interface language, content locale and sidebar preference are independent. The desktop preview offers 1440, 768 and 390 pixel frames. Tablet users can switch between form and preview. A mobile menu and fullscreen drawer keep keyboard navigation available.
- An interrupted mutation requires a read of the current state before retry. An invitation delivery failure can leave an invited account that supports resend. Media deletion conflicts can include references in drafts, publications and historical versions.
- Normal text uses ivory or secondary grey on dark surfaces. The fine separator is decorative. Interactive borders use the brighter control color. Focus uses a two-pixel yellow outline. Verify keyboard focus return, 320-pixel reflow and reduced motion alongside desktop workflows.

The supporting draft also suggested a return-to-original-route login, a three-way leave-editor dialog, exact wireframe dimensions, searchable user names across pages, additional component variants, preview timestamps, and design prototypes. These proposals have no separate implementation approval. The approved requirements are recorded in section 2.1.2. The interface uses the actual API capabilities for filtering, history metadata and publication status.
