# Terang

Starter project Next.js dengan App Router dan TypeScript.

## Private invoice PDFs

Set server-only `INVOICE_PDF_DIR` to a dedicated persistent directory. Local default is `./private-invoices`. Compose mounts `invoice-pdfs` at `/app/private-invoices` for the node user. Mount the same directory on every web instance. Keep it outside public, media, CDN and build paths, with only the service account allowed to write. Keep custom paths outside the checkout and Docker build context. Use a local filesystem supporting exclusive creation and sync. Monitor free space and cleanup warnings.

Before rollout, drain writes and back up PostgreSQL and the private volume together. Verify mount ownership and restore access. Apply the approved Prisma migrations and deploy a matching generated client and server together. Keep writes paused if rolling back to handlers unaware of stored PDFs. Preserve the volume when recreating containers. Back up media and renderer assets for future edits. Restrict and encrypt backups as invoice data.

For recovery, pause writes and drain in-flight transactions on all instances. Restore a consistent database and volume pair. Compare `SELECT id, "pdfKey" FROM "Invoice" WHERE "pdfKey" IS NOT NULL` with files named `<32 lowercase hex>-<64 lowercase SHA-256 hex>.pdf`. Verify referenced checksums before resuming. Restore missing or damaged bytes from matching backups. Quarantine only unreferenced regular files matching this format after checking the live primary. Recheck before purging under the backup retention policy. Repeat after crashes or cleanup warnings. A staged file can precede database visibility.

## Menjalankan proyek

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Edit `app/page.tsx` untuk mulai membangun halaman.

## Docker

Jalankan versi production dengan Docker Compose:

```bash
docker compose up --build
```

Buka http://localhost:3000. Untuk menghentikan container, jalankan `docker compose down`.

## Backend & CMS

Implementasi API sesuai [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md) (Prisma + PostgreSQL) dijelaskan di [docs/BACKEND.md](./docs/BACKEND.md). Seluruh dokumentasi proyek ada di folder [`docs/`](./docs).
