# Backend TERANG CMS

Implementasi backend dari `api_contract.md` memakai route handler Next.js (`app/api/v1/**`) + Prisma + PostgreSQL.

## Menjalankan lokal

1. Salin environment:
   ```bash
   cp .env.example .env
   ```
   Isi `DATABASE_URL`, `AUTH_SECRET` (wajib, minimal 32 karakter acak), `REVALIDATE_SECRET`, dan `SEED_ADMIN_PASSWORD` (wajib saat membuat admin pertama). Contoh membuat secret acak:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. Siapkan database PostgreSQL (lokal atau `docker compose up -d db`).
3. Jalankan migrasi dan seed:
   ```bash
   npm run db:deploy
   npm run db:seed
   ```
4. Jalankan aplikasi:
   ```bash
   npm run dev
   ```

Seed membuat admin pertama dari `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` yang wajib diisi di environment. Tidak ada password default; seed akan gagal jika password kosong, kurang dari 12 karakter, atau masih berupa placeholder. Seed bersifat idempotent dan tidak menimpa konten yang sudah diedit lewat CMS.

Untuk menguji validasi konten dan perubahan draft serentak, jalankan `node scripts/content-regression.mjs`. Skrip membutuhkan PostgreSQL lokal dan izin membuat database. Skrip memakai koneksi `terang_dev` untuk membuat database uji terpisah, lalu menjalankan migrasi dan seed di database uji. Server, media, dan webhook pengujian berjalan secara terisolasi. Database dan direktori uji dihapus setelah pengujian.

Pengujian sesi, undangan, reset password, dan perubahan admin serentak menggunakan `node scripts/auth-regression.mjs`. Skrip memakai isolasi yang sama dan menangkap email pada server loopback.

Jalankan `node scripts/media-regression.mjs` untuk pengujian media dengan direktori default yang terisolasi. Tambahkan `--custom-directory` untuk smoke test `MEDIA_DIR` terpisah.

## Menjalankan dengan Docker

```bash
cp .env.example .env
docker compose up -d db
npm run db:deploy
npm run db:seed
docker compose up --build
```

`web` memakai database `db` di jaringan Compose, sedangkan `db:deploy`/`db:seed` dari host memakai `localhost:5432` sesuai `.env`.

## Struktur utama

| Path | Isi |
|---|---|
| `prisma/schema.prisma` | Skema pengguna, sesi, konten berversi, koleksi, media, settings |
| `prisma/seed.ts` | Seed dari `locales/*.json`, `data/projectGallery.ts`, dan aset di `public/assets` |
| `lib/server/api.ts` | Format respons sukses/error, `ApiError`, validasi Zod |
| `lib/server/auth.ts` | JWT access token, refresh token rotasi, sesi, preview token, rate limit login |
| `lib/server/content.ts` | Perakitan respons publik agar bentuknya sama dengan `getDictionary` |
| `lib/server/content-admin.ts` | Validasi patch dan pengecekan kelengkapan sebelum publish |
| `lib/server/revalidate.ts` | Pengirim webhook HMAC ke `/api/revalidate` dengan retry 1s/5s/30s |
| `app/api/v1/admin/media/route.ts` | Upload ke `MEDIA_DIR` atau `public/uploads`, disajikan lewat `/uploads/**` |

## Endpoint yang tersedia

### Publik

- `GET /api/v1/content?locale=id|en`
- `GET /api/v1/services?locale=...`
- `GET /api/v1/projects?locale=...&featured=true|false`
- `GET /api/v1/gallery?locale=...`
- `GET /api/v1/clients-trust?locale=...`
- `GET /api/v1/settings?locale=...`

Semua endpoint publik menerima header `X-Preview-Token`. Dengan token valid, respons memakai draft, menyertakan item `isPublished: false`, mengirim `meta.preview: true`, dan `Cache-Control: no-store`. Klien/testimoni tetap wajib `isApproved: true`.

### Auth

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/forgot-password`
- `POST /api/v1/auth/reset-password`
- `POST /api/v1/auth/accept-invite`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/logout-all`
- `PATCH /api/v1/auth/password`

### Admin (Bearer access token)

- Konten: `GET/PATCH /api/v1/admin/content/:locale`, `POST .../publish`, `DELETE .../draft`, `GET .../versions`, `POST .../versions/:version/restore`
- Layanan: `GET/POST /api/v1/admin/services`, `GET/PUT/DELETE /api/v1/admin/services/:id`, `PATCH /api/v1/admin/services/reorder`
- Proyek: `GET/POST /api/v1/admin/projects`, `GET/PUT/DELETE /api/v1/admin/projects/:id`, `PATCH /api/v1/admin/projects/reorder`
- Galeri: `GET/POST /api/v1/admin/gallery`, `GET/PUT/DELETE /api/v1/admin/gallery/:id`, `PATCH /api/v1/admin/gallery/reorder`
- Klien: `GET/POST /api/v1/admin/clients`, `GET/PUT/DELETE /api/v1/admin/clients/:id`, `PATCH /api/v1/admin/clients/reorder`
- Testimoni: `GET/POST /api/v1/admin/testimonials`, `GET/PUT/DELETE /api/v1/admin/testimonials/:id`, `PATCH /api/v1/admin/testimonials/reorder`
- Media: `GET/POST /api/v1/admin/media`, `GET/DELETE /api/v1/admin/media/:id`
- Settings: `GET/PUT /api/v1/admin/settings`
- Pengguna: `GET/POST /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id`, `POST /api/v1/admin/users/:id/resend-invite`
- Preview: `POST /api/v1/admin/preview-token`

## Regression checks

- `npm run test:regression:content`, `npm run test:regression:auth`, `npm run test:regression:media`, `npm run test:regression:api`, and `npm run test:regression:seed` run individual isolated suites.
- `npm run test:regression` runs the suites sequentially and stops on the first failure to limit Windows memory pressure.
- Every integration suite needs a local PostgreSQL connection in `DATABASE_URL` with permission to create and drop disposable databases. The harness creates isolated databases, app copies, secrets, and media directories, then verifies cleanup. It does not target the configured database by name unless the disposable database itself is created by the harness.
- `npm run smoke:auth` checks the dummy hash plus legacy bcrypt and versioned long-password verification.

### Preview & revalidate

- `GET /api/preview?token=...&locale=id` mengaktifkan Next.js Draft Mode dan menyimpan token di cookie `httpOnly`.
- `GET /api/preview/exit` mematikan Draft Mode.
- `POST /api/revalidate` menerima webhook HMAC dari backend (`X-Signature: sha256=...`), memverifikasi timestamp maksimal 5 menit, lalu menjalankan `revalidateTag` dan `revalidatePath`.

## Catatan implementasi

- Field gambar pada konten statis disimpan sebagai `imageMediaId`; respons publik mengubahnya menjadi `imageUrl` agar sesuai kontrak. Nilai `imageUrl` lama juga masih diterima sebagai fallback.
- Validasi SEO saat `PATCH` konten: `title` maksimal 60 karakter, `description`/`ogDescription` maksimal 160 karakter, dan media OG minimal 1200x630 px (bila dimensi media diketahui).
- `footer.contact`, `footer.socialLinks`, dan `contactCtaSection.ctaUrl` selalu dibentuk dari `settings`.
- `GET /api/v1/projects` tanpa `featured` mengembalikan semua proyek published; `/content` memakai proyek `isFeatured` (fallback ke semua published bila tidak ada yang featured).
- Undangan dan reset password dikirim lewat `MAIL_WEBHOOK_URL`. Di production, backend menolak mengirim email bila webhook belum diatur; token tidak pernah dicetak ke log production. Di development, tautan email dicetak ke log agar alur bisa diuji.
- Rate limit login disimpan di memori proses dan dihitung per email (bukan per IP yang bisa dipalsukan lewat header). Untuk deployment multi-instance, ganti dengan Redis/DB.
- Recovery quota tersimpan di PostgreSQL dan diserialisasi dengan lock akun. Login limit tetap process-local/email-only; untuk production multi-instance tambahkan rate limit bersama berdasarkan akun dan IP yang berasal dari proxy tepercaya yang dikonfigurasi, bukan header forwarding dari client langsung.
- Pagination users memakai page/limit bilangan bulat positif, stable order `createdAt DESC, id ASC`, dan batas limit 100. Content history membatasi limit 50. Reorder menggunakan lock tabel dan transaksi Serializable; daftar ID yang dikirim dipindah ke prefix, sisanya mempertahankan urutan relatif, lalu semua rank dinormalisasi.
- Password yang baru ditulis memakai format bcrypt dengan prehash SHA-256 agar seluruh password diperiksa. Hash bcrypt lama masih bisa dibaca dan tetap memiliki batas historis 72 byte sampai password diganti atau direset. Deploy versi yang mendukung kedua format ke seluruh instance sebelum menerima penulisan password baru.
- Rotasi, logout, dan perubahan kredensial menggunakan lock baris per akun. Riwayat `replacedBySessionId` menghubungkan penerus dalam satu keluarga sesi. Pertahankan riwayat ini selama kredensial terkait masih berlaku.
- `DELETE /api/v1/admin/media/:id` menolak dengan `409 MEDIA_IN_USE` jika media masih dipakai proyek, galeri, klien, konten statis, atau versi konten. Respons admin hanya memilih field media yang aman; `storagePath` tidak pernah dikirim ke klien.
- Foto galeri dan media lain disajikan dari route `/uploads/**`, jadi `MEDIA_DIR` bisa diarahkan ke volume Docker tanpa harus berada di dalam `public/`.
- Upload menggunakan Sharp dari instalasi Next.js. Sertakan dependensi opsional Next.js untuk platform runtime. Format yang didukung diperiksa dengan decoder dan batas piksel/frame sebelum ditulis.
- Penulis referensi mengambil lock bersama pada baris media dalam urutan ID. DELETE mengambil lock eksklusif sebelum memeriksa koleksi dan JSON konten. Jalankan perubahan melalui API atau seed agar lock ini dipakai. Penghapusan SQL langsung dapat melewati pemeriksaan JSON dan aturan API.
- File dibuat sebelum insert media dan origin mensyaratkan baris media aktif. Jika insert ditolak secara pasti, server mencoba menghapus file. Jika hasil insert tidak diketahui, file dipertahankan untuk rekonsiliasi. DELETE commit ke database terlebih dahulu, kemudian mencoba menghapus file hingga tiga kali. Aset bundel berada di luar cleanup ini.
- Pesan `[media] Cleanup pending` dan `[media] Verify upload insert before cleanup` mencantumkan path publik yang dihasilkan. Setelah menghentikan penulisan media dan memulihkan koneksi database, cocokkan nama file terkelola dengan baris media sebelum menghapus orphan di root upload. Crash sebelum insert atau setelah commit DELETE juga dapat menyisakan orphan. Arahkan CDN melalui origin ini dan kelola cache lama secara terpisah.
