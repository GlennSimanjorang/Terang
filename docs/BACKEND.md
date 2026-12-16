# TERANG Backend

Backend menggunakan Next.js Route Handlers, TypeScript, Prisma, dan PostgreSQL. Implementasi endpoint dan DTO yang menjadi acuan ada di [API_CONTRACT.md](API_CONTRACT.md). Landing page memakai DTO backend melalui buildContent. Dictionary lokal menyediakan fallback pembacaan publik.

## Arsitektur dan direktori

| Path | Tanggung jawab |
|---|---|
| `app/api/v1/**/route.ts` | Public API, authentication, dan admin/CMS Route Handlers. |
| `app/api/preview/**` | Draft Mode entry dan exit Next.js. |
| `app/api/revalidate/route.ts` | HMAC webhook penerima invalidasi cache. |
| `app/api/media-file/[...path]/route.ts`, rewrite `/uploads/**` di `next.config.ts` | Serving file managed setelah memverifikasi baris media aktif. |
| `lib/server/api.ts` | Envelope, `ApiError`, parsing JSON, locale dan validation helpers. |
| `lib/server/auth.ts`, `password.ts`, `password-policy.ts`, `mail.ts` | JWT, sessions, token lifecycle, role checks, password formats, and direct Resend submission. |
| `lib/server/content.ts`, `content-admin.ts`, `content-store.ts`, `defaults.ts` | Public DTO assembly, strict content validation, publication/version lifecycle, seeded defaults. |
| `lib/server/collections.ts` | Collection schemas, DTO translation, transactional ordering. |
| `lib/server/media-image.ts`, `media-references.ts`, `media-usage.ts`, `media-storage.ts` | Image decode/limits, reference locks, usage protection, managed file I/O. |
| `lib/server/invoice-math.ts`, `invoice-format.ts`, `invoice-pdf-model.ts`, `invoice-masters.ts`, `invoice-schemas.ts`, `invoices.ts`, `invoice-pdf.ts` | Logika murni invoice, schema/DTO master & invoice, transaksi penomoran, dan render PDF (`pdfkit`). |
| `lib/server/settings.ts`, `revalidate.ts`, `query.ts` | Settings DTO, signed invalidation webhook, query validation. |
| `prisma/schema.prisma`, `prisma/migrations/` | PostgreSQL schema and incremental migrations. |
| `prisma/seed.ts`, `lib/server/seed-config.ts` | Idempotent initial content/media/settings/admin seed. |
| `scripts/*-regression.mjs` | Isolated integration and concurrency regression suites. |

Current schema contains `User`, `Session`, `PasswordResetToken`, `StaticContent`, `ContentVersion`, `Service`, `Project`, `GalleryItem`, `Client`, `Testimonial`, `Media`, `Setting`, `Issuer`, `BankAccount`, `Customer`, `InvoiceSequence`, `Invoice`, `InvoiceSection`, and `InvoiceItem` (with `InvoiceStatus`). Migrations include the initial schema, `20261208000000_cms_service_and_media`, and `20261214000000_invoices`. The CMS migration adds nullable Service.mediaId and Media.originalFilename without backfilling existing records.

## Requirements and local environment

Verified local setup: Windows, Laragon PostgreSQL 16.16, Node.js 22.18.0, Prisma 6.19.3. Docker/Linux execution and production deployment were not verified in Phase 00.3.5.

1. Use Node.js 22 and PostgreSQL 16 (or a compatible local PostgreSQL instance). Create a dedicated development database; do not point development tooling to production/shared data.
2. Install the locked dependencies and generate the Prisma client:

   ```powershell
   npm.cmd ci
   npx.cmd prisma validate
   npm.cmd run db:generate
   ```

3. Copy `.env.example` to `.env` and set the local database URL and random secrets. Keep `.env` untracked and do not paste its values into logs or reports. Example URL shape only:

   ```text
   DATABASE_URL=postgresql://<user>:<password>@localhost:5432/<database>?schema=public
   ```

   `AUTH_SECRET` must be a non-placeholder random value of at least 32 characters. `REVALIDATE_SECRET` must be a separate random value shared with the receiving Next.js revalidation route. Generate secrets locally, for example with Node’s `crypto.randomBytes`; never use the example or development placeholders.

4. Apply the checked-in migration and seed:

   ```powershell
   npm.cmd run db:deploy
   npm.cmd run db:seed
   ```

5. Start the development server:

   ```powershell
   npm.cmd run dev
   ```

`npm.cmd run db:deploy` applies existing migrations. For creating a schema migration during development, use `npm.cmd run db:migrate` only on a disposable/development database and commit the generated incremental migration with its source change. Never use `db:push` as a substitute for a migration in a shared or production environment. Do not reset a database containing user data.

## Environment variables

| Variable | Required behavior |
|---|---|
| `DATABASE_URL` | PostgreSQL connection. Local tools use a loopback database; integration harnesses require permission to create/drop disposable databases. |
| `AUTH_SECRET` | Required for access JWT and preview JWT signing/verification; at least 32 characters and not placeholder. Refresh credentials are opaque and hashed at rest, not JWT-signed. |
| `REVALIDATE_SECRET` | HMAC shared secret for webhook. If absent, backend logs a warning and skips outgoing revalidation; receiving endpoint rejects requests without configured secret. Set in any integrated environment. |
| `SITE_URL` | Explicit application origin required for password reset links. Use a recipient-reachable HTTPS origin in production. Loopback is for same-device development. Also used by outgoing revalidation. |
| `RESEND_API_KEY` | Required for password reset emails. Use a Resend key with sending access. Store it in a private server environment or an ignored local env file. |
| `MAIL_FROM` | Required sender address or `Display Name <address>`. Use the testing sender locally and a verified domain for production. |
| `MEDIA_DIR` | Managed upload root. Empty uses `<project>/public/uploads`; production should use persistent storage. Docker web service uses `/app/uploads`. |
| `MEDIA_BASE_URL` | Optional public origin/prefix prepended to generated `/uploads/...` URLs. Configure trusted HTTPS origin in production. |
| `MEDIA_MAX_BYTES` | Optional upload byte cap; default 10 MiB. Image side/pixel/frame bounds are fixed in `lib/server/media-image.ts`. |
| `SEED_ADMIN_NAME` | Optional first admin display name; defaults to `TERANG Admin`. |
| `SEED_ADMIN_EMAIL` | Valid email required if no active admin exists. Use a non-production account for local development. |
| `SEED_ADMIN_PASSWORD` | Required if no active admin exists; 12–128 characters, rejects placeholder/common values and email equality. Never use a production credential locally. |

The checked-in `.env.example` contains sample local connection/default values and blank secret fields; it is not a production configuration. Review each value and never copy credentials from another environment.

## Seed behavior

The seed populates 20 initial media records, static content for `id`/`en`, initial services/projects/gallery, settings, and—only if there is no active admin—an administrator from the seed variables. Existing seeded records use upserts with empty updates, so they are not overwritten by replay. Existing static content/history and settings are preserved. If an active administrator already exists, first-admin variables are not used to replace that account’s password.

The Windows `scripts/run-seed.mjs` wrapper starts the local TypeScript runner and preloads a Windows-only `process.geteuid` compatibility function in the child process. It preserves the child exit code and does not change application-wide process state. Run the supported command `npm.cmd run db:seed`. This Windows behavior passed isolated seed replay tests; Linux/container seed behavior remains unverified.

## Docker

`docker-compose.yml` defines PostgreSQL and a web container. For local evaluation:

```powershell
docker compose up -d db
npm.cmd run db:deploy
npm.cmd run db:seed
docker compose up --build web
```

Host-run Prisma commands connect through the loopback `DATABASE_URL`; the web container uses the Compose service hostname and a named media volume. Set valid secrets before starting the web service. Compose currently contains development-oriented database defaults: replace them through an approved deployment configuration before any shared deployment. Docker/Linux behavior was not part of the verified Windows acceptance and must be tested before relying on it.

## API and access summary

The complete method/path/request/response inventory is in [API_CONTRACT.md §6](API_CONTRACT.md#6-inventaris-endpoint-terverifikasi). Public content endpoints are GET-only. Authentication endpoints cover login, refresh, recovery, current user, logout, logout-all, and password change. Admin endpoints cover static content lifecycle, five collections and reorder, media, settings, user creation, management and administrator password resets, and preview token issuance.

Admin access uses Bearer access tokens; only `admin` and `editor` roles exist. Editors may edit/publish content, edit/reorder collections, upload/read media and request preview; deletion, user management, approval, and settings writes require admin as detailed in the contract. Access credentials expire after 15 minutes; refresh credentials after 7 days and rotate on use. The login throttle is process-local/email-keyed and is not suitable as a distributed production limiter.

## Media storage and serving

Uploads use multipart fields `file` and `folder`; managed formats are JPEG, PNG, WebP, AVIF, and GIF (SVG is not accepted). The backend decodes the file, checks format/MIME agreement, size/dimensions/frame bounds, writes a generated UUID filename, then creates the media row. Public URLs use `/uploads/<folder>/<uuid>.<ext>` (optionally prefixed by `MEDIA_BASE_URL`) and are rewritten through the record-gated media route. The route serves only managed generated paths with a live media record and uses the stored MIME plus `X-Content-Type-Options: nosniff`. SVG files under `public/assets/demo-logos/` are bundled illustrative frontend assets, not managed CMS uploads or approved client records.

Keep the configured media directory persistent and backed up with the database. The DB transaction and filesystem operations cannot be atomic together. Insert outcomes that are uncertain retain the file for reconciliation; committed deletion is followed by retryable file cleanup. Crashes can leave orphan files. Reconcile only managed generated paths after stopping writes and checking database references. Do not remove bundled assets or files outside the managed upload root. Direct SQL can bypass JSON reference protection; use API/seed paths for media references.

## Development, build, and verification commands

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run lint
npx.cmd tsc --noEmit
npx.cmd prisma validate
npm.cmd run db:generate
npm.cmd run smoke:auth
npm.cmd run test:regression:content
npm.cmd run test:regression:auth
npm.cmd run test:regression:media
npm.cmd run test:regression:api
npm.cmd run test:regression:seed
npm.cmd run test:regression
```

`test:regression` runs content, auth, media, API consistency, then seed suites **sequentially**, stopping on first nonzero exit to avoid concurrent Next.js resource contention. Individual integration suites use an isolated PostgreSQL database, app process, generated secrets, and media directory; they require local PostgreSQL credentials with permission to create and drop disposable databases. The harness verifies cleanup. Never repoint its maintenance connection away from the expected local `terang_dev` safety guard. These tests do not use or mutate the target development schema itself.

`smoke:auth` checks dummy, legacy bcrypt, and versioned password hash behavior. `test:regression:media -- --custom-directory` additionally exercises a custom isolated media directory. Phase 00.3.5 ran all five suites successfully on the stated Windows/Laragon environment; this is not evidence of production deployment readiness.

## CMS sessions and browser verification

The CMS BFF reuses database-backed sessions. A signed HttpOnly, SameSite=Lax cookie identifies the active session for up to seven days and uses a Secure __Host- cookie in production. The BFF issues short-lived access JWTs internally and checks the session on each request. Concurrent requests use the same session ID and avoid rotating refresh tokens. The existing Bearer and refresh endpoints retain their original contract. The BFF validates same-origin requests for mutations.

Run the browser regression with node scripts/cms-regression.mjs over the same disposable-database harness. Set CMS_TEST_BROWSER to a compatible installed Chromium browser executable when Playwright Chromium is unavailable.

For a visual comparison, serve a pre-CMS checkout on a separate loopback port and set `CMS_BASELINE_URL` to its origin. Run `node scripts/cms-visual-regression.mjs` against the disposable database harness. It compares eleven public sections in both languages at four viewport widths. `CMS_TEST_FONT_DIR` can supply the site's Google Fonts stylesheet as `google-fonts.css` and the font files under their original basenames. This allows reproducible measurements with the site's production fonts offline. `CMS_VISUAL_DIFF_DIR` optionally receives the mismatched section images.

## Preview, mail, and revalidation configuration

- Preview token is created by `POST /api/v1/admin/preview-token`, is read-only and locale-bound, and expires in 15 minutes. Public API requests pass it as `X-Preview-Token`. Browser Draft Mode entry is `/api/preview?token=...&locale=id`; it redirects and sets HttpOnly preview and Next Draft Mode cookies. Exit is `/api/preview/exit`.
- CMS preview obtains authorization through POST /api/cms/preview. The BFF stores a temporary locale-bound HttpOnly cookie and the iframe uses the actual locale page with cmsPreview=1. Draft rendering requires a valid CMS session and preview cookie.
- For local development, add your Resend sending key as `RESEND_API_KEY` to the ignored `.env`, set `MAIL_FROM="TERANG <onboarding@resend.dev>"`, and set `SITE_URL=http://localhost:3000`. Restart the application after editing its environment. Loopback links open only on the device running the application.
- The testing sender is restricted to the email associated with the Resend account. For production, verify your sending domain in Resend, configure `MAIL_FROM` with an address on that domain, and set `SITE_URL` to the recipient-reachable HTTPS origin. Keep the API key private and leave `RESEND_DEBUG` off so raw provider errors stay out of application logs. [Resend sender restrictions](https://resend.com/docs/api-reference/errors)
- Password recovery uses the official Resend SDK. Direct account creation and administrator password resets work independently of email configuration. The legacy `MAIL_WEBHOOK_URL` transport was removed. The content revalidation webhook is independent.
- Password recovery gives the same public response for known and unknown addresses, including when Resend rejects submission. Application failure logs contain the flow and a sanitized reason.
- In the Resend dashboard, look up the recipient and time under Emails for delivery events, or check Logs for a rejected API request. Provider acceptance means Resend returned an email ID. Confirm inbox receipt with the recipient separately. [Resend email API and logs](https://resend.com/features/email-api)
- Webhook request uses raw JSON body and `X-Signature: sha256=<hex HMAC-SHA256>`. Receiver verifies the raw bytes in constant time, accepts timestamps no more than five minutes old or one minute in the future, validates JSON event/locales/tags, then revalidates tags and `/{locale}` paths. Sender makes one initial attempt plus up to three retries (delays 1s/5s/30s; each request timeout 5s). Revalidation failure after successful publication does not roll back the database transaction. External CDN cache invalidation is not guaranteed by this endpoint.

## Direct user onboarding and password management

- Administrators use **Add user** to create an active Administrator or Editor account and assign its initial password. The CMS defaults to Editor and confirms the password locally. Login works with the assigned credentials immediately.
- Administrators use **Reset password** for another user. Reset preserves role and status and revokes all target sessions and outstanding recovery tokens in one transaction. Both roles can change their password through **My account** after providing the current password. The initiating session stays active and other sessions and reset tokens are revoked. Email recovery revokes all sessions. Protected endpoints reject revoked access tokens before JWT expiry.
- New passwords contain 6 to 64 Unicode code points with no composition requirements. The server preserves whitespace and other characters, rejects a password equal to the account email, and uses the existing versioned SHA-256 prehash before bcrypt. The bcrypt legacy verifier remains available for existing accounts. The six-character minimum was approved for usability and is below the 15-character single-factor minimum in NIST guidance. Use longer, unique passwords. [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)
- The former accept and resend APIs return `410 INVITATION_RETIRED`. Resend still requires administrator authorization. The old CMS acceptance page redirects to login. Historical Prisma invitation fields and status remain for compatibility. Deployment requires no schema migration or historical data changes.
- For isolated browser verification, run `node scripts/cms-regression.mjs --direct-onboarding-only`. Set `CMS_TEST_BROWSER` to an installed Chromium browser executable if needed. The harness uses disposable users and mocked Resend. To check manually in an isolated environment, create an editor, sign in separately, reset the editor password from the admin session and verify the editor is signed out. Sign in with the new credentials and change the password via **My account**.

## Known limitations and deployment prerequisites

- Before public/multi-instance auth deployment, provide shared account+trusted-proxy IP rate limiting; do not trust arbitrary forwarded IP headers.
- Verify production mail, Docker/Linux seed, multi-instance locking, and external cache behavior in the target deployment.
- Keep media on persistent storage and establish monitoring/reconciliation for filesystem orphan cleanup.
- Legacy bcrypt hashes retain historical >72-byte equivalence until user password replacement; new password writes use versioned SHA-256 prehash plus bcrypt.
- Client/testimonial ordering is endpoint-specific: admin lists and combined `/content` use `order ASC, id ASC`, while standalone `/clients-trust` uses `order ASC` only, so ties there have no stable tie-break. Reorder normalizes ranks. Additional reorder-vs-create/delete/update races remain unverified; details are in [API_CONTRACT.md §10–§13](API_CONTRACT.md#10-collection-settings-dan-user-request-shapes).
- Unsupported methods may return framework-generated 405 with an empty body/no Content-Type rather than the API JSON envelope.
- Pagination maxima intentionally differ by endpoint. Legacy media rows can have a null original filename.
- The Phase 00.2 individual test matrix is not available; only aggregate totals/findings were recoverable.
- Landing reads the same server DTO as the public API. Verify externally managed CDN behavior before production rollout.
- The company wordmark is a bundled asset. Testimonial management is available in the CMS.
- Invoice PDF rendering uses `pdfkit` (`serverExternalPackages: ["pdfkit"]` and `outputFileTracingIncludes` for `assets/fonts/invoice/**` in `next.config.ts`). Server-side PDF rendering has been verified on Windows only and has not yet been tested in Docker/Linux.

See [API_CONTRACT.md §13](API_CONTRACT.md#13-known-limitations-and-follow-up) for severity and follow-up detail. Do not mark these deferred items as implemented until verified.
