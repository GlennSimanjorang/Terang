# TERANG CMS — Direct Implementation

Build the functional CMS in the TERANG Next.js application. The 17 finalized requirements below govern implementation. The existing website and TERANG design system provide the visual reference. Endpoint details and deployment instructions are maintained in [API_CONTRACT.md](API_CONTRACT.md) and [BACKEND.md](BACKEND.md).

| Stage | Deliverable |
|---|---|
| A | Protected CMS routes, reusable UI components, responsive shell, bilingual navigation and role-aware actions. |
| B | Login, password recovery, session restoration and coordinated renewal, account and logout. |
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

User Management V2 uses three compact cards for total, active, and inactive accounts. The counts cover the complete user collection. The paginated table combines case-insensitive name or email search with role and status filters. The desktop toolbar targets 240px for search, 140px for role, and 130px for status, with 36px control heights. Controls wrap on smaller screens.

The table shows initials, account identity, localized roles and statuses, and a keyboard-accessible action menu. The authenticated account is marked by user ID. Its menu offers profile editing only. Administrators can change other eligible users’ roles, reset their passwords, and activate or deactivate their accounts.

Add, Edit, and Reset Password use centered dialogs with a scrollable form body and visible header and footer. Add User defaults to Editor and creates an active account with an administrator-assigned password. Edit keeps email read-only and preserves self-role protection. Password fields use inline visibility controls and validation. Reset Password revokes the target's sessions and leaves account status unchanged.

Deactivation uses the shared destructive confirmation. Activation uses a neutral confirmation. Both are reversible account status changes. The last active administrator is protected by the backend, and users cannot be permanently deleted. Successful changes use the CMS toast.

Run `node scripts/cms-regression.mjs --users-only` for isolated Chromium verification. Set `CMS_USER_SCREENSHOTS` to a directory to save desktop, laptop, and mobile captures.

## 2.1.19 Authentication & Account

Login, Forgot Password, and Reset Password share the Editorial Split layout in the authentication route group. The full-height desktop layout pairs TERANG yellow artwork with a dark panel and a centered form up to 390px wide. The layout uses the existing wordmark asset, Manrope and DM Sans tokens, and the shared ID/EN switcher. At 860px and below, the artwork is hidden and the dark panel displays the wordmark in its header. The document can scroll when space is limited.

Orbital Motion uses a decorative SVG with asymmetrical elliptical paths. Two layers rotate in opposite directions over 30 and 22 seconds. Two markers follow their ellipses over 20 and 24 seconds. The fixed brand words CAHAYA, MANUSIA, and MOMEN move independently on staggered eight-second loops with an 8–16px range. The artwork stays mounted during client navigation. Forms enter with a 190ms opacity and translation transition. The application uses CSS transforms for motion and does not require a runtime animation dependency.

The desktop pause control stops the artwork at its current position and retains that setting during navigation within the authentication layout. Reduced motion stops the orbital and type animations and removes the form transition. The hidden mobile artwork has no running animations. The SVG and brand artwork text stay out of the focus order and screen-reader navigation.

The three forms share localized labels, focus treatment, and feedback. Login and Reset Password reuse the CMS inline password controls, and the reset form uses the Phase 1 Unicode password validator. Recovery keeps the generic response and uses a single recovery state for invalid, expired, or used links. Switching language keeps the current route and any required reset query. Successful reset returns to sign-in with a token-free confirmation URL. The existing account, session, authorization, and Resend contracts apply to all three routes.

Run `node scripts/auth-ui-regression.mjs` for isolated browser verification with mocked Resend. Set `CMS_AUTH_SCREENSHOTS` to a directory for desktop and mobile captures, and set `CMS_AUTH_RECORD=1` to capture 32 seconds of orbital motion as WebM. The browser check follows a complete rotation and checks the transforms on both sides of each animation boundary.

Phase 3 verification covered six Chromium viewport sizes from 1920×1080 to 390×844 and an additional 390×420 viewport for limited vertical space. It passed navigation continuity, pause and reduced motion, keyboard login, in-flight submission protection, generic recovery, expired and used links, Unicode reset, and session revocation. Authentication and API consistency regressions passed. The full CMS browser suite still reaches the pre-existing 1366px sidebar-scroll assertion.

### My Account V2

My Account uses the Two Column Workspace. The left 40% holds Profile Information and Login Sessions. Account Security uses the right 60%. A container query switches to a single column when the CMS content width reaches 730px, including space occupied by the sidebar. The mobile and keyboard order is Profile Information, Account Security, then Login Sessions.

The read-only profile uses the authenticated user’s name, email, role, and status. Initials and role labels are shared with User Management. Both administrators and editors can change their password using independent visibility controls, inline validation, and the existing 6–64 Unicode character policy. A successful request clears the fields, restores masking, and displays the CMS toast. The current session stays active and other sessions are revoked.

The Login Sessions card uses a neutral confirmation for the current device and the shared destructive confirmation for all sessions. Both confirmations start on Cancel, remain open on failure, and use the existing sign-out endpoints and login redirect. All profile, password, and session controls are available in Indonesian and English.

Run `node scripts/cms-regression.mjs --account-only` for isolated Chromium verification. Set `CMS_ACCOUNT_SCREENSHOTS` to a directory to save the workspace, validation, and confirmation captures.

Chromium verification passed at six viewport sizes from 1920×1080 through 390×844 and with both sidebar modes. It covered both roles and locales, field validation, keyboard navigation, confirmation focus and Escape, request failure and retry, and session revocation. A password change kept the requesting session active. Current-device sign-out preserved another session, and all-session sign-out revoked every session. Authentication, API consistency, and focused User Management regressions passed. The full CMS browser suite still stops at the pre-existing 1366px sidebar-scroll assertion.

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

### Global UI Polish Phase 1

The protected CMS uses document scrolling for page content. The desktop sidebar and the 64px topbar remain sticky to the viewport. The sidebar has a persistent brand header, an independently scrolling link region, and a footer with My Account and View website. At heights of 280px or less, the links and footer share a single scroll region below the wordmark. The 232px and 72px sidebar widths, icon alignment, language switcher, and stored sidebar preference are retained.

The previous regression used 1366×720 and expected a scrollbar regardless of content. The navigation measured 648px and fit below the 64px logo at both 720px and 768px. At 620px it could scroll, but the footer scrolled away with the links. The replacement coverage checks the standard-height fit and requires real independent scrolling at 1366px with taller text and at a shorter viewport. It also verifies keyboard access, the fixed logo and footer, and the fallback at 220px.

Mobile navigation uses the shared drawer and one scroll region. The close control stays visible while links scroll. Internal navigation dismisses the drawer after existing navigation guards approve the route. Resizing into desktop mode releases the mobile modal and its scroll lock. The main grid can shrink within its allocated column, and the profile dropdown can scroll locally when viewport height is limited.

Run `node scripts/cms-regression.mjs --shell-only` for focused verification. Set `CMS_SHELL_SCREENSHOTS` to a directory to collect the shell captures. The full CMS suite proceeds past the sidebar and dashboard. Its next blocker is the legacy SEO recovery test, which expects an Open preview button for the website iframe that the approved SEO workspace removed.

Focused shell verification passed in Chrome and Edge at all eight requested viewport sizes and the short-height cases. It checked every approved protected workspace for horizontal overflow at 1366px, 1024px, 390px, and 360px. It also covered sticky controls, unsaved editor changes during sidebar toggles, nested Gallery media-picker focus and scroll locking, and navigation for administrators and editors in ID and EN. Focused My Account verification passed in Chrome. The installed Firefox binary did not establish a Playwright session, and WebKit was unavailable.

### Visual regression hotfix, Phase 1.1

The fresh pre-hotfix Chromium run measured a 16px separation between Ringkasan and SITUS WEB and a centered 68×68px yellow avatar. The reported overlap and oval avatar did not reproduce in that run. The sidebar filled the viewport at all measured sizes. At 1366×768 and 1280×720 the navigation fit, so wheel input left its scroll position at zero. At 1366×500 and 1280×475 the same input moved the navigation independently while the logo and footer stayed in place. The Next.js development indicator was present in the development run. The hotfix does not change its positioning.

The sidebar restores the approved flex layout and original navigation spacing. The logo sits above a single navigation scroller. My Account and View Website follow the navigation groups inside that scroller and remain reachable at short heights. The desktop topbar, profile menu bounds, and guarded mobile navigation dismissal retain the Phase 1 improvements. The My Account profile restores the approved 68px circular yellow-accent avatar, centered name and email stack, and content-sized role indicator within the existing 40:60 workspace.

Run `node scripts/cms-regression.mjs --visual-restoration-only` for the focused shell and My Account checks. The shell checks row and heading geometry, wheel and keyboard scrolling, and thumb dragging when a native scrollbar gutter is present. Normal navigation can fit at 1366 by 768 and 1280 by 720. The test also covers enlarged navigation text and shorter viewports to exercise actual overflow. The My Account checks cover avatar dimensions and color, vertical name and email order, centering, and role indicator width. Set `CMS_SHELL_SCREENSHOTS` and `CMS_ACCOUNT_SCREENSHOTS` to capture the two workspaces.

### Responsive navigation, Phase 1.2.1

The compact navigation applies below 768px and in portrait layouts up to 1100px wide. Its topbar keeps the menu button, existing TERANG wordmark, ID / EN switcher, and account trigger. The account dropdown shows the full name, role, and account actions. The breadcrumb and inline identity remain visible in rail layouts.

The compact drawer is 288px wide, limited by the viewport, and uses the dynamic viewport height. The wordmark and close control share a header above a single navigation scroller. My Account and View Website follow the links in that same scroller. The shared dialog handles focus, Escape, backdrop dismissal, and background scroll locking. Moving from the drawer to a rail layout closes the drawer and returns focus to the sidebar toggle.

The compact drawer enters from the left over 250ms with ease-out and exits toward the left with ease-in. The backdrop fades independently. The shared dialog remains open through the exit, and links in the drawer navigate after it finishes. Reduced motion skips the slide and fade.

Landscape layouts from 768px through 1100px start with the existing collapsed rail. Its expanded state is held in the current CMS shell. Desktop widths above 1100px continue to use the existing saved `terang-sidebar` preference. Tablet toggles leave that preference intact.

Run `node scripts/cms-regression.mjs --navigation-only` for the focused Chromium checks. Set `CMS_SHELL_SCREENSHOTS` to capture mobile, tablet portrait, tablet landscape, and desktop examples.

The focused suite passed at 360 × 640, 390 × 844, 430 × 932, 768 × 1024, 1024 × 768, 1280 × 720, 1366 × 768, 1440 × 900, and 1920 × 1080. It covered ID and EN navigation, Administrator and Editor visibility, independent wheel and keyboard scrolling, dropdown and drawer focus, backdrop and route dismissal, and preservation of the desktop preference across viewport changes. A 1024 × 500 landscape case exercised overflow in both rail states. Verification used Chromium viewport emulation with disposable accounts.

### Responsive collection pages, Phase 1.2.2

Project Gallery and Clients & Trust share responsive controls. At widths below 768px, search fills the space beside the status filter and can wrap above it when space is tight. Reorder and the primary Add action share an equal-width row. From 768px through 1100px, the filter and action groups stay compact and wrap as groups when the available content width requires it. Above 1100px, the Add action remains in the original desktop header.

Project Gallery uses one, two, and three columns across the mobile, tablet, and desktop layouts. Clients & Trust uses two columns on mobile and three on tablet and desktop. The existing 16:9 frames keep Gallery photo cover. Mobile and tablet logo frames constrain their inner grid tracks so tall logos fit with centered containment. Responsive titles wrap within their cards and reorder rows, and mobile card gaps use 12px. The shell provides the existing 16px mobile page padding.

Run `node scripts/cms-regression.mjs --responsive-collections-only` for the focused Chromium checks. Set `CMS_COLLECTION_SCREENSHOTS` to capture both pages in Indonesian and English.

Both pages passed at 360 × 640, 390 × 844, 430 × 932, 768 × 1024, 1024 × 768, and 1366 × 768 in both interface languages. A 768 × 600 landscape check confirmed the toolbar wraps with the expanded rail. The isolated fixtures verified keyboard menus, combined search and status filtering, and saved reorder changes. A tall logo fixture also exposed clipping in the original desktop preview rules. The containment correction applies at mobile and tablet widths.

### Skeleton loading, Phase 2.1

The authenticated shell stays mounted around the protected route boundary. Its fallback selects placeholders for the destination page. Page Content and My Account render their static or server-provided content as soon as that route is ready. Dashboard keeps its heading, links, and publication labels visible while individual metrics and statuses load. The editor, collections, Media Library, SEO, settings, and users retain their headings and controls and reserve space only for unavailable data. Preview and media picker loading stays within the existing overlay or panel.

Shared placeholder blocks use `#242424` with a subtle `#303030` horizontal shimmer over 1.6 seconds. Reduced motion uses a static fill. They reuse the existing grid, card, table, and form classes. Gallery and Clients retain their respective responsive column counts, and account placeholders use the existing profile, sessions, and security grid areas. Decorative shapes are hidden from assistive technology. Pending regions mark themselves busy and use localized status announcements.

Loading follows request state. The editor reuses drafts already loaded for the selected language. Media and user results may remain visible while the same query refreshes, with actions suspended during that refresh and while a new search term is pending. New filter and page keys use their own loading regions. Failures and empty responses return to the existing page states.

Run `node scripts/cms-regression.mjs --skeleton-only` for the focused Chromium checks. Set `CMS_SKELETON_SCREENSHOTS` to capture gated loading states.

The focused checks passed at 390 × 844, 768 × 1024, 1024 × 768, and 1366 × 768 using held API responses in the disposable test app. They covered the responsive collection grids, the split editor, both interface languages, cached language snapshots, the nested media picker, search, failure and empty states, reduced motion, and shell persistence across navigation. Page Content and My Account were checked through fast client navigation. Their server-only fallbacks were outside the held API cases.

### Empty, no-results, and error states, Phase 2.2

The shared `WorkspaceState` renders empty collections, empty folders, filtered results, and data-loading errors. Collection states use the standard CMS surface and a 46px icon container. Compact states fit inside pickers, tables, previews, and existing workspaces. Status text and actions are localized in Indonesian and English. Empty and filtered results use status announcements. Load failures use an alert.

Project Gallery, Clients & Trust, Media Library, and User Management distinguish successful empty responses from filtered results and request failures. Media Library and nested media pickers also distinguish empty folders. Empty-state creation actions use the existing permissions. Clearing filters resets search, filters, and pagination where applicable, restores search focus, and preserves the media view preference.

Services and Featured Projects explain missing fixed records as a configuration issue. Dashboard metrics and publication statuses identify unavailable values individually. The split content editor, section preview, SEO, version history, and Site Settings use contextual states where applicable. The Page Content index and My Account continue to use their existing server-supplied data.

Retryable errors expose a request-scoped retry. Authentication, authorization, and missing-resource responses have separate copy. A transient refresh failure can retain previously loaded data in the same context. Stale collection results remain visible with their actions unavailable until the refresh succeeds. The existing Phase 2.1 skeletons remain in use while required data is unavailable and a request is pending.

Run `node scripts/cms-regression.mjs --workspace-states-only` for focused Chromium coverage with controlled API responses and disposable accounts. Set `CMS_STATE_SCREENSHOTS` to capture representative states.

The focused Chromium checks cover 360×640, 390×844, 768×1024, 1024×768, and 1366×768. They exercise both locales, Admin and Editor permissions, empty and filtered collections, folder states, fixed-record and access errors, failed and successful retries, and retained background results. The Phase 2.1 skeleton checks also cover responsive placeholders, loading transitions, persistent navigation, and reduced motion.

### Workspace state refinements, Phase 2.2.1

At 600px and below, the Media Library follows the existing mobile header breakpoint. The upload action spans the available width, followed by a native folder selector with localized folder names and counts from the existing count requests. Browsers that support customizable native selects show a dark menu with a yellow selected option. Other browsers use their system picker. Search and the Grid/List controls share one row. Wider layouts keep the existing folder buttons.

Recoverable refresh failures with usable previous results use an inline workspace state. It places a neutral icon beside the message and the retry action on the right, with the action below the text on mobile. Requests with no usable data keep their existing error presentation.

The Clients & Trust and Gallery search labels previously drew a focus outline while the CMS-wide `:focus-visible` rule also outlined their nested inputs. Composite fields now draw the accent outline on their wrapper while the input is focused. Standalone fields and separately focusable controls retain their own keyboard focus indicators.

The focused Chromium workspace-state checks exercise Media Library at 360, 390, 430, 768, 1024, and 1366px widths, including localized folder counts, both upload entry points, populated and empty folders, and preserved list mode. They also check focus with clicks and Tab, simulated invalid field styling, compact retry behavior at mobile and desktop widths, and the full error state on initial failure. The focused skeleton checks continue to cover the approved loading layouts.

### Pending and action states, Phase 2.3

Async CMS actions use the shared `PendingButton` with a contextual Indonesian or English label, an accessible busy state, and a spinner that is static under reduced motion. The idle content reserves the button's space during the request. Mutation handlers lock synchronously where repeated clicks or form submissions could trigger overlapping writes. Forms preserve input on failure, and confirmation dialogs keep cancellation unavailable while their request is active. An unconfirmed request timeout asks the user to check the latest data before trying again.

The existing CMS toast surface now shows one notification at a time, with success, error, warning, and information tones. Durations are four, eight, six, and four seconds respectively. Hover and keyboard focus pause dismissal. Toasts sit above sticky actions or inside the active upload or media detail drawer. Validation, permission, and recoverable request errors stay inline.

Collection, Media Library, User Management, and content refresh requests are separate from writes. Confirmed writes can announce success before the read settles. A failed read uses the existing workspace state, and retry repeats the read only. Stale results retain their existing action restrictions. Upload queues retain successful files and retry failed files individually. Progress stays indeterminate until the transport reports measurable bytes.

Coverage includes fixed and editable collections, Media Library and its picker, the split editor and SEO, Website Settings, User Management, and My Account. Dashboard and the Page Content index remain read-oriented and use the shared load recovery states. Run `node scripts/cms-regression.mjs --pending-actions-only` with the isolated fixture database. Set `CMS_ACTION_SCREENSHOTS` to capture desktop and mobile states. The focused checks use controlled request delays and errors to exercise duplicate saves, confirmation recovery, partial uploads, reduced motion, and localized feedback.

The focused Chromium action run passed at 390, 768, 1024, and 1366px. It covered Gallery reorder and refresh-only recovery, Services form retry, SEO draft and publication, Website Settings recovery, Media Library partial upload and individual retry, and My Account password change recovery. It also verified toast dismissal and the existing reduced-motion preference. The full regression suite and production build are deferred to Full Functional QC.

The Gallery and Clients responsive checks passed at six widths in both languages, including keyboard menus, filters, and persisted reorder. The fixture run still reports the existing desktop Apple logo frame overflow. User Management workspace checks passed for role editing, activation, deactivation, localization, and pagination. The supplemental browser onboarding flow stopped at sign-in with the submit button still disabled in the isolated editor context. The isolated authentication API checks verified administrator password reset, session revocation, and permission restrictions.

### Targeted visual fixes, Phase 3.2

The client-logo frame uses the same zero-minimum grid track and image sizing at desktop, tablet, and mobile widths. At 1366px, the Apple fixture previously rendered a 369px-tall image box inside a 193px-tall frame. The containment rules preserve the 16:9 frame, `object-fit: contain`, and the existing 12px mobile and 24px wider padding.

Invalid fields in collection drawers use the semantic error border through a drawer-scoped selector. Focus retains its independent yellow outline. The compact Media Library upload retry uses shorter visible text in Indonesian and English, retains the full accessible pending label, and reserves space for the spinner in that control.

The focused Chromium check passed for portrait, landscape, square, and transparent logo fixtures at 390, 1024, and 1366px. It checked normal and invalid borders with and without focus and confirmed that both upload button labels fit during held requests in Indonesian and English. Run `node scripts/cms-regression.mjs --targeted-visual-only` and set `CMS_VISUAL_SCREENSHOTS` to capture the results.

### Collection validation and upload retry, Phase 3.2.1

Collection drawers use the existing input constraints and bilingual required-field checks with native validation tooltips disabled. Recognized server validation paths appear as localized messages beside their controls, including media selection and translated fields. Each message is linked with `aria-describedby`. The first invalid control receives focus, with its language tab or collapsed settings revealed as needed. Unmapped and request-level errors remain in the general notice area.

Individual Media Library upload retries keep their idle dimensions and show a centered spinner while pending. The retry retains a localized accessible name and follows the existing reduced-motion setting. Upload status and progress remain in the queue row.

The focused Chromium checks passed for bilingual required fields, inline server errors, correction and resubmission, and keyboard focus. The retry button stayed 72×32px at 390px and 1366px, with one request after rapid clicks. Run `node scripts/cms-regression.mjs --collection-inline-only` and set `CMS_INLINE_SCREENSHOTS` to capture the inline error and the idle and pending retry states.

### Confirmation scroll lock and terminology, Phase 3.3

Chromium reproduced background scrolling with Website Settings at 1366px and SEO Publish at 390px. A wheel gesture moved the workspace from 70px to the top while each confirmation was open. The shared document lock now follows the native modal state, keeping the scrollbar gutter reserved and the background locked until the last modal closes. Dialog content retains its own scrolling.

The workspace heading, loading state, navigation, and breadcrumbs share **Selected Projects / Proyek Pilihan**. Publication status, action, pending text, and success feedback use shared Indonesian and English labels. The existing hidden and approval labels retain their separate meanings.

Run `node scripts/cms-regression.mjs --interaction-terminology-only` for focused Chromium checks of the scroll lock, nested dialogs, workspace naming, publication labels, and pending button dimensions.

The focused checks passed at 1366px desktop and 390px mobile. They verified position and width preservation, internal dialog scrolling, nested lock release, bilingual navigation and publication copy, and stable pending dimensions. Escape returned focus to both standard confirmation launchers and to Restore inside Version History. Closing the outer asynchronous Version History dialog did not return focus to its launcher during the check.

### Keyboard interaction and focus restoration, Phase 4.2

Version History captures its launcher before the request disables the button. A retry uses the same launcher. The shared modal restores focus without scrolling when the target is still available and focus can return without interrupting another modal. Restore confirmation keeps its own focus return inside Version History.

Gallery and Clients & Trust share keyboard handling for their existing action menus. Enter or Space opens the menu and focuses the first enabled action. Arrow keys and Home or End move between enabled actions. Escape returns focus to the trigger, and Tab or Shift+Tab continues through the page. Edit drawers and delete confirmations take focus on open and return it to an available trigger on dismissal.

Run `node scripts/cms-regression.mjs --interaction-focus-only` for focused Chromium coverage on an isolated database. Before the fix, Chromium reproduced both collection menus opening without moving focus to an action.

After the fix, Chromium passed at 1366×768 and 390×844. The checks covered menu keys, pointer dismissal, edit and delete overlay focus, successful deletion of disposable records, delayed Version History loading, failed loading and retry, nested Restore dismissal, and return to the History launcher without moving the page. Affected-file ESLint and `git diff --check` passed.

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
- An interrupted mutation requires a read of the current state before retry. An administrator password reset revokes the target user sessions. Share the assigned password securely. Media deletion conflicts can include references in drafts, publications and historical versions.
- Normal text uses ivory or secondary grey on dark surfaces. The fine separator is decorative. Interactive borders use the brighter control color. Focus uses a two-pixel yellow outline. Verify keyboard focus return, 320-pixel reflow and reduced motion alongside desktop workflows.

The supporting draft also suggested a return-to-original-route login, a three-way leave-editor dialog, exact wireframe dimensions, searchable user names across pages, additional component variants, preview timestamps, and design prototypes. These proposals have no separate implementation approval. The approved requirements are recorded in section 2.1.2. The interface uses the actual API capabilities for filtering, history metadata and publication status.
