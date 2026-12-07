# API Contract — Backend & CMS Website TERANG

Dokumen ini menjadi acuan kontrak API untuk pengembangan Backend (BE) dan CMS agar konten website **TERANG** (yang saat ini masih statis di `locales/id.json` dan `locales/en.json`) dapat dikelola secara dinamis.

---

## 1. Informasi Umum

- **Base URL (contoh):** `/api/v1`
- **Format Data:** `application/json` (kecuali upload media menggunakan `multipart/form-data`)
- **Dukungan Bahasa (`locale`):** `id` | `en` (mengacu pada `types/i18n.ts`)
- **Autentikasi Admin/CMS:** Bearer Token (`Authorization: Bearer <access_token>`); hanya ada dua peran, `admin` dan `editor` (lihat 3.1)
- **Kontak pengunjung:** lewat link WhatsApp (tombol "MULAI PROYEK" dan footer). Tidak ada form inquiry dan tidak ada penyimpanan pesan masuk di BE.

### Prinsip Bentuk Data

`GET /api/v1/content` mengembalikan objek dengan bentuk yang **sama persis** dengan `getDictionary(locale)` di `lib/i18n.ts`, sehingga semua komponen (`Header`, `Footer`, section) yang bertipe `ReturnType<typeof getDictionary>` tidak perlu diubah. Endpoint koleksi (`/services`, `/projects`, `/gallery`, `/clients-trust`) mengembalikan **objek section yang sama** dengan yang tertanam di `/content`, hanya diambil terpisah.

### Format Response Standar

**Sukses:**
```json
{
  "success": true,
  "data": {},
  "meta": {
    "locale": "id",
    "timestamp": "2026-11-30T13:00:00Z"
  }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Pesan error yang mudah dibaca",
    "details": []
  }
}
```

---

## 2. Public Endpoints (Dikonsumsi Frontend Website)

Semua endpoint publik hanya mengembalikan data yang berstatus published (dan `isApproved: true` untuk klien/testimoni). Dengan token preview yang valid (lihat 4.2), endpoint yang sama mengembalikan draft dan item yang belum published, dengan `meta.preview: true` dan header `Cache-Control: no-store`.

Endpoint settings juga memvalidasi token dan mengirim metadata/header preview, tetapi payload settings tetap memakai sumber tersimpan saat ini karena settings tidak memiliki model draft.

### 2.1 Ambil Seluruh Konten Halaman (Pengganti `getDictionary`)
Mengambil seluruh konten terstruktur per bahasa untuk merender halaman utama (`app/[locale]/page.tsx`) dalam satu request. Teks section berasal dari versi published di `PATCH /admin/content/:locale` (setelah `publish`, lihat 4.1); item koleksi berasal dari endpoint admin masing-masing; kontak dan sosial media berasal dari `settings`.

- **Endpoint:** `GET /api/v1/content`
- **Query Params:**
  - `locale` *(required)*: `id` atau `en`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "homeLabel": "Beranda",
    "headerCta": "HUBUNGI KAMI",
    "seo": {
      "title": "...",
      "description": "...",
      "ogTitle": "...",
      "ogDescription": "...",
      "ogImageUrl": "https://cdn.example.com/og/terang-id.jpg",
      "ogImageAlt": "..."
    },
    "hero": {
      "eyebrow": "PENYELENGGARA ACARA TERPADU",
      "bodyDesktop": "...",
      "bodyResponsive": "...",
      "workCta": "LIHAT KARYA KAMI",
      "contactCta": "MULAI PROYEK",
      "scrollCue": "GULIR UNTUK MENJELAJAHI ↓",
      "imageUrl": "https://cdn.example.com/hero.jpg",
      "imageAlt": "...",
      "mediaLabel": "...",
      "annotationDesktop": "CAHAYA / MANUSIA / GERAK",
      "annotationTablet": "CAHAYA / MANUSIA / GERAK",
      "annotationMobile": "CAHAYA / MANUSIA",
      "captionDesktop": "...",
      "captionResponsive": "..."
    },
    "introduction": {
      "label": "LEBIH DARI SEKADAR ACARA",
      "headingFirst": "SEBUAH",
      "headingSecond": "PENGALAMAN.",
      "bodyDesktop": "...",
      "bodyTablet": "...",
      "bodyMobile": "...",
      "capabilities": "KONSEP / PERENCANAAN / PRODUKSI / EKSEKUSI TEKNIS / OPERASIONAL LAPANGAN",
      "cta": "KENALI TERANG",
      "annotation": "DICIPTAKAN UNTUK SETIAP MOMEN.",
      "imageUrl": "https://cdn.example.com/intro.jpg",
      "captionResponsive": "..."
    },
    "services": {
      "label": "LAYANAN KAMI",
      "heading": "LAYANAN KAMI.",
      "bodyDesktop": "...",
      "bodyCompact": "...",
      "explore": "JELAJAHI",
      "detail": {
        "openDetails": "Lihat detail layanan",
        "whatWeDo": "APA YANG KAMI LAKUKAN",
        "close": "TUTUP"
      },
      "items": [
        {
          "id": "svc_01",
          "order": 1,
          "title": "KONSEP ACARA & ARAHAN KREATIF",
          "descriptionDesktop": "...",
          "descriptionCompact": "...",
          "capabilities": ["Pengembangan konsep acara", "Visi kreatif", "Perjalanan audiens"]
        }
      ]
    },
    "selectedProjects": {
      "eyebrow": "04 / PROYEK PILIHAN",
      "heading": "PENGALAMAN YANG KAMI HADIRKAN.",
      "viewAll": "LIHAT SEMUA PROYEK",
      "items": [
        {
          "id": "prj_01",
          "slug": "konser-live-produksi-panggung",
          "order": 1,
          "title": "KONSER LIVE / PRODUKSI PANGGUNG",
          "category": "ACARA LIVE / DESAIN PANGGUNG / PENCAHAYAAN",
          "annotation": "CAHAYA / MANUSIA / MOMEN",
          "imageUrl": "https://cdn.example.com/projects/konser.jpg",
          "imageAlt": "Panggung konser hitam putih dengan sorot cahaya dan penonton.",
          "isFeatured": true
        }
      ]
    },
    "capabilities": {
      "eyebrow": "DARI IDE PERTAMA HINGGA CUE TERAKHIR",
      "headingFirstLine": "DARI KONSEP",
      "headingSecondLine": "HINGGA ACARA BERLANGSUNG.",
      "support": "...",
      "annotation": "DARI RENCANA KE PANGGUNG",
      "imageUrl": "https://cdn.example.com/capabilities.jpg",
      "imageAlt": "...",
      "stages": [
        { "order": 1, "title": "ARAHAN KREATIF", "description": "..." }
      ],
      "closing": "..."
    },
    "whyTerang": {
      "eyebrow": "MENGAPA TERANG / KEUNGGULAN KAMI",
      "heading": "PRESISI. KREATIVITAS. KOLABORASI.",
      "columns": [
        {
          "category": "GAGASAN",
          "title": "PEMIKIRAN KREATIF",
          "description": "...",
          "metadata": "KONSEP / CERITA / PENGALAMAN"
        }
      ]
    },
    "clientsTrust": {
      "eyebrow": "KLIEN & KEPERCAYAAN",
      "heading": "KEPERCAYAAN DIBANGUN MELALUI HASIL KERJA.",
      "introduction": "...",
      "logosLabel": "...",
      "note": "Logo klien dan testimoni hanya akan ditampilkan setelah mendapat persetujuan.",
      "logos": [
        {
          "id": "cli_01",
          "name": "Nama Klien",
          "logoUrl": "https://cdn.example.com/logos/client-01.svg",
          "alt": "Logo Nama Klien",
          "width": 124,
          "order": 1
        }
      ],
      "testimonials": [
        {
          "id": "tst_01",
          "quote": "...",
          "clientName": "Nama Klien",
          "role": "Jabatan",
          "projectName": "Nama Proyek"
        }
      ]
    },
    "projectGallery": {
      "eyebrow": "GALERI PROYEK",
      "heading": "MOMEN YANG KAMI HIDUPKAN.",
      "previous": "Proyek sebelumnya",
      "next": "Proyek berikutnya",
      "close": "Tutup foto",
      "placeholder": "Ilustrasi galeri sementara buatan AI",
      "items": [
        {
          "id": "gal_01",
          "order": 10,
          "imageUrl": "https://cdn.example.com/gallery/arena-lights.webp",
          "alt": "Sorot cahaya keemasan menyapu panggung merah di hadapan penonton konser",
          "title": "Konser arena",
          "description": null,
          "objectPosition": "50% 50%",
          "isPlaceholder": false
        }
      ]
    },
    "contactCtaSection": {
      "imageUrl": "https://cdn.example.com/contact.jpg",
      "imageCaption": "...",
      "eyebrow": "PUNYA VISI? WUJUDKAN BERSAMA.",
      "headingLine1": "PUNYA VISI?",
      "headingLine2": "WUJUDKAN BERSAMA.",
      "description": "...",
      "annotation": "MULAI DARI VISI",
      "ctaUrl": "https://wa.me/6281318635758?text=Halo%20Terang%2C%20saya%20ingin%20mendiskusikan%20acara."
    },
    "footer": {
      "navigationLabel": "Navigasi footer",
      "navigation": [
        { "id": "work", "label": "KARYA" },
        { "id": "services", "label": "LAYANAN" },
        { "id": "about", "label": "TENTANG" },
        { "id": "contact", "label": "KONTAK" }
      ],
      "contactTitle": "HUBUNGI KAMI",
      "contact": {
        "email": "Workboxradio@gmail.com",
        "phone": "+62 813-1863-5758",
        "whatsappUrl": "https://wa.me/6281318635758"
      },
      "socialLabel": "SOCIAL MEDIA",
      "socialLinks": [
        { "platform": "instagram", "label": "@officialtele.id", "url": "https://www.instagram.com/officialtele.id/" }
      ],
      "copyright": "© TERANG. HAK CIPTA DILINDUNGI.",
      "tagline": "WE SHAPE THE LIGHT."
    },
    "navigation": {
      "label": "Navigasi utama",
      "menuHeading": "Navigasi",
      "openMenu": "Buka menu navigasi",
      "closeMenu": "Tutup menu navigasi",
      "items": [
        { "id": "about", "label": "Tentang" },
        { "id": "services", "label": "Layanan" },
        { "id": "work", "label": "Karya" },
        { "id": "contact", "label": "Kontak" }
      ],
      "tagline": "DICIPTAKAN UNTUK SETIAP MOMEN."
    },
    "language": {
      "label": "Bahasa",
      "switchTo": "Ganti bahasa ke"
    }
  }
}
```

Catatan:
- `footer.navigation[].id` memetakan ke anchor `#work`, `#services`, `#about`, `#contact`. Frontend tidak lagi mencocokkan berdasarkan urutan array.
- `contactCtaSection.ctaUrl` dan `footer.contact.whatsappUrl` dibentuk BE dari `settings` (lihat 2.6). Label tombol tetap `hero.contactCta`.
- `isPlaceholder: true` berarti foto masih sementara; frontend menampilkan `projectGallery.placeholder`.
- `seo` dipakai `generateMetadata` di `app/[locale]/layout.tsx` (menggantikan title, description, dan Open Graph yang di-hardcode). `ogTitle` dan `ogDescription` bernilai `null` jika kosong; frontend memakai `title` dan `description` sebagai gantinya. Canonical dan `hreflang` (`alternates`) tetap dibentuk frontend dari locale dan URL situs, tidak dikelola di CMS.
- Batas yang divalidasi saat simpan: `title` maksimal 60 karakter, `description` dan `ogDescription` maksimal 160 karakter, gambar OG minimal 1200×630 px.

### 2.2 Daftar Layanan (`Services`)
- **Endpoint:** `GET /api/v1/services`
- **Query Params:** `locale` (`id` | `en`)
- **Response `200 OK`:** `data` berisi objek yang sama dengan `content.services` di 2.1.
```json
{
  "success": true,
  "data": {
    "label": "LAYANAN KAMI",
    "heading": "LAYANAN KAMI.",
    "bodyDesktop": "...",
    "bodyCompact": "...",
    "explore": "JELAJAHI",
    "detail": {
      "openDetails": "Lihat detail layanan",
      "whatWeDo": "APA YANG KAMI LAKUKAN",
      "close": "TUTUP"
    },
    "items": [
      {
        "id": "svc_01",
        "order": 1,
        "title": "KONSEP ACARA & ARAHAN KREATIF",
        "descriptionDesktop": "...",
        "descriptionCompact": "...",
        "capabilities": [
          "Pengembangan konsep acara",
          "Visi kreatif",
          "Perjalanan audiens"
        ]
      }
    ]
  }
}
```

### 2.3 Proyek Pilihan (`Selected Projects`)
- **Endpoint:** `GET /api/v1/projects`
- **Query Params:**
  - `locale` (`id` | `en`)
  - `featured` *(optional)*: `true` | `false`
- **Response `200 OK`:** `data` berisi objek yang sama dengan `content.selectedProjects` di 2.1.
```json
{
  "success": true,
  "data": {
    "eyebrow": "04 / PROYEK PILIHAN",
    "heading": "PENGALAMAN YANG KAMI HADIRKAN.",
    "viewAll": "LIHAT SEMUA PROYEK",
    "items": [
      {
        "id": "prj_01",
        "slug": "konser-live-produksi-panggung",
        "order": 1,
        "title": "KONSER LIVE / PRODUKSI PANGGUNG",
        "category": "ACARA LIVE / DESAIN PANGGUNG / PENCAHAYAAN",
        "annotation": "CAHAYA / MANUSIA / MOMEN",
        "imageUrl": "https://cdn.example.com/projects/konser.jpg",
        "imageAlt": "Panggung konser hitam putih dengan sorot cahaya dan penonton.",
        "isFeatured": true
      }
    ]
  }
}
```

### 2.4 Galeri Proyek (`Project Gallery`)
Carousel di `sections/ProjectGallery.tsx`, terpisah dari Selected Projects. Pengganti `getProjectGalleryItems(locale)` di `data/projectGallery.ts`.

- **Endpoint:** `GET /api/v1/gallery`
- **Query Params:** `locale` (`id` | `en`)
- **Response `200 OK`:** `data` berisi objek yang sama dengan `content.projectGallery` di 2.1, item diurutkan naik berdasarkan `order`.
```json
{
  "success": true,
  "data": {
    "eyebrow": "GALERI PROYEK",
    "heading": "MOMEN YANG KAMI HIDUPKAN.",
    "previous": "Proyek sebelumnya",
    "next": "Proyek berikutnya",
    "close": "Tutup foto",
    "placeholder": "Ilustrasi galeri sementara buatan AI",
    "items": [
      {
        "id": "gal_01",
        "order": 10,
        "imageUrl": "https://cdn.example.com/gallery/arena-lights.webp",
        "alt": "Sorot cahaya keemasan menyapu panggung merah di hadapan penonton konser",
        "title": "Konser arena",
        "description": null,
        "objectPosition": "50% 50%",
        "isPlaceholder": true
      }
    ]
  }
}
```
Pemetaan ke tipe `GalleryItem` di frontend: `imageUrl` → `image`, `isPlaceholder` → `placeholder`, `description: null` → `undefined`.

### 2.5 Klien & Testimoni (`Clients & Trust`)
Hanya mengembalikan logo dan testimoni dengan `isApproved: true`.

- **Endpoint:** `GET /api/v1/clients-trust`
- **Query Params:** `locale` (`id` | `en`)
- **Response `200 OK`:** `data` berisi objek yang sama dengan `content.clientsTrust` di 2.1.
```json
{
  "success": true,
  "data": {
    "eyebrow": "KLIEN & KEPERCAYAAN",
    "heading": "KEPERCAYAAN DIBANGUN MELALUI HASIL KERJA.",
    "introduction": "...",
    "logosLabel": "...",
    "note": "Logo klien dan testimoni hanya akan ditampilkan setelah mendapat persetujuan.",
    "logos": [
      {
        "id": "cli_01",
        "name": "Nama Klien",
        "logoUrl": "https://cdn.example.com/logos/client-01.svg",
        "alt": "Logo Nama Klien",
        "width": 124,
        "order": 1
      }
    ],
    "testimonials": [
      {
        "id": "tst_01",
        "quote": "...",
        "clientName": "Nama Klien",
        "role": "Jabatan",
        "projectName": "Nama Proyek"
      }
    ]
  }
}
```

### 2.6 Pengaturan Situs & Kontak WhatsApp (`Settings`)
Sumber tunggal untuk kontak di footer dan tombol CTA WhatsApp (menggantikan nilai yang saat ini di-hardcode di `sections/Footer.tsx` dan `sections/ContactCta.tsx`).

- **Endpoint:** `GET /api/v1/settings`
- **Query Params:** `locale` (`id` | `en`)
- Header opsional `X-Preview-Token`: token preview yang valid membuat respons memakai `meta.preview: true` dan `Cache-Control: no-store`. Karena settings tidak memiliki draft, payload tetap berasal dari settings tersimpan saat ini. Token invalid, kedaluwarsa, atau locale-nya berbeda ditolak dengan `401 INVALID_PREVIEW_TOKEN`.
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "contact": {
      "email": "Workboxradio@gmail.com",
      "phone": "+62 813-1863-5758",
      "whatsappNumber": "6281318635758",
      "whatsappUrl": "https://wa.me/6281318635758"
    },
    "socialLinks": [
      { "platform": "instagram", "label": "@officialtele.id", "url": "https://www.instagram.com/officialtele.id/" }
    ],
    "whatsappCta": {
      "prefilledText": "Halo Terang, saya ingin mendiskusikan acara.",
      "url": "https://wa.me/6281318635758?text=Halo%20Terang%2C%20saya%20ingin%20mendiskusikan%20acara."
    }
  }
}
```
- `whatsappUrl` = `https://wa.me/{whatsappNumber}`.
- `whatsappCta.url` = `https://wa.me/{whatsappNumber}?text={encodeURIComponent(prefilledText)}`, dibentuk BE sesuai `locale`, sehingga halaman `/en` memakai teks bahasa Inggris.

---

## 3. Admin / CMS Endpoints (Protected)

Semua endpoint di bawah ini wajib menyertakan header `Authorization: Bearer <token>`, kecuali endpoint yang ditandai publik di 3.1. Aksi di luar izin peran dijawab `403 FORBIDDEN` (matriks izin ada di 3.1).

### 3.1 Autentikasi & Peran CMS

**Peran:** hanya `admin` dan `editor`.

**Token:**
- `accessToken` (JWT) berlaku 15 menit, berisi klaim `sub` (user id), `role`, dan `sid` (session id).
- `refreshToken` (opaque) berlaku 7 hari dan **sekali pakai** (rotasi di setiap refresh).
- BE memeriksa `sid` masih aktif di setiap request, sehingga logout, penonaktifan akun, dan ganti password berlaku seketika, bukan menunggu token kedaluwarsa.

**Endpoint publik (tanpa `Authorization`):**
- `POST /api/v1/auth/login` — body `{ "email", "password" }`
- `POST /api/v1/auth/refresh` — body `{ "refreshToken" }`
- `POST /api/v1/auth/forgot-password` — body `{ "email" }`
- `POST /api/v1/auth/reset-password` — body `{ "token", "newPassword" }`
- `POST /api/v1/auth/accept-invite` — body `{ "token", "password" }`

**Endpoint terautentikasi (admin dan editor):**
- `GET /api/v1/auth/me` — profil user yang sedang login
- `POST /api/v1/auth/logout` — body `{ "refreshToken" }`; mencabut keluarga sesi yang dimiliki user dan semua penerusnya. Pasangan access token yang belum kedaluwarsa dan refresh token dari sesi yang sama tetap dapat menyelesaikan logout jika rotasi sudah menang terlebih dahulu. Pasangan ini hanya berlaku untuk logout.
- `POST /api/v1/auth/logout-all` — mencabut semua sesi milik user
- `PATCH /api/v1/auth/password` — body `{ "currentPassword", "newPassword" }`; mencabut semua sesi lain

**Respons `login`, `refresh`, dan `accept-invite` (`200`):**
```json
{
  "success": true,
  "data": {
    "accessToken": "...",
    "refreshToken": "...",
    "expiresIn": 900,
    "user": {
      "id": "usr_01",
      "name": "Nama User",
      "email": "user@example.com",
      "role": "editor"
    }
  }
}
```

**Aturan:**
- **Login:** email salah dan password salah dijawab sama (`401 INVALID_CREDENTIALS`). Saat ini lima kegagalan per email dalam satu proses selama 15 menit mengunci login 15 menit (`429 TOO_MANY_ATTEMPTS` dengan header `Retry-After`). Pembatasan gabungan email dan IP lintas instance belum tersedia. Akun `disabled` dengan kredensial benar: `403 ACCOUNT_DISABLED`. Akses CMS dan refresh hanya berlaku untuk akun `active`.
- **Refresh:** token lama langsung tidak berlaku setelah dipakai. Pemakaian ulang token yang sudah dirotasi dan belum kedaluwarsa menghasilkan `401 REFRESH_TOKEN_REUSED` dan mencabut keluarga sesi tersebut, termasuk penerusnya. Login lain tetap berlaku. Token kedaluwarsa menghasilkan `401 INVALID_REFRESH_TOKEN`. Jika rotasi sudah selesai sebelum autentikasi `logout-all`, ulangi logout-all dengan access token terkini.
- **Password:** minimal 12 karakter, maksimal 128, tidak boleh sama dengan email. `currentPassword` yang salah pada `PATCH /auth/password` dijawab `422 VALIDATION_ERROR` dengan `details` pada field tersebut.
- **Lupa password:** `forgot-password` selalu menjawab `202` tanpa membocorkan apakah email terdaftar. Email berisi link sekali pakai berlaku 1 jam; maksimal 3 permintaan per jam per email. `reset-password` mencabut semua sesi user.
- **Undangan:** token berlaku 72 jam dan sekali pakai. Pengiriman ulang menggantikan token sebelumnya selama akun berstatus `invited`. `accept-invite` mengaktifkan akun dan langsung mengembalikan token seperti login.

**Kode error auth:**

| HTTP | `code` | Kapan |
|---|---|---|
| 400 | `INVALID_TOKEN` | Token undangan atau reset tidak valid, kedaluwarsa, atau sudah dipakai |
| 401 | `UNAUTHORIZED` | Access token tidak ada, tidak valid, kedaluwarsa, atau sesinya dicabut. Klien mencoba refresh sekali; jika gagal, arahkan ke login |
| 401 | `INVALID_CREDENTIALS` | Email atau password salah |
| 401 | `INVALID_REFRESH_TOKEN` | Refresh token tidak dikenal atau kedaluwarsa |
| 401 | `REFRESH_TOKEN_REUSED` | Refresh token yang sudah dipakai dipakai lagi |
| 403 | `FORBIDDEN` | Peran tidak punya izin untuk aksi ini |
| 403 | `ACCOUNT_DISABLED` | Akun dinonaktifkan |
| 429 | `TOO_MANY_ATTEMPTS` | Terlalu banyak percobaan login; lihat `Retry-After` |

**Matriks izin:**

| Aksi | `admin` | `editor` |
|---|---|---|
| Auth: login, refresh, logout, `me`, ubah password sendiri | ✓ | ✓ |
| Baca semua data admin (konten, versi, koleksi, media, settings) | ✓ | ✓ |
| Ubah draft teks statis: `PATCH`, buang draft, `restore` | ✓ | ✓ |
| Publish teks statis (`POST .../publish`) | ✓ | ✓ |
| Koleksi: tambah, ubah, reorder (services, projects, gallery, klien, testimoni), termasuk `isPublished` | ✓ | ✓ |
| Menyetujui logo klien atau testimoni (`isApproved: true`) | ✓ | ✗ |
| Koleksi: `DELETE` | ✓ | ✗ |
| Media: upload | ✓ | ✓ |
| Media: `DELETE` | ✓ | ✗ |
| Preview token | ✓ | ✓ |
| Settings: `PUT` (kontak, sosial media, teks WhatsApp) | ✓ | ✗ |
| Manajemen pengguna (3.9) | ✓ | ✗ |

Editor yang mencoba mengirim `isApproved: true` mendapat `403 FORBIDDEN`; editor tetap boleh mengubah field lain pada klien atau testimoni yang sudah disetujui, dan `isApproved` tidak berubah.

### 3.2 Manajemen Konten Statis & Teks Section
Mengelola semua teks tetap per bahasa. Item koleksi (layanan, proyek, galeri, klien, testimoni) dikelola lewat endpoint 3.3 sampai 3.6, dan kontak lewat 3.8.

- `GET /api/v1/admin/content/:locale` — Ambil draft, versi published, dan status versi
- `PATCH /api/v1/admin/content/:locale` — Simpan perubahan ke **draft** (belum tampil di website)
- `POST /api/v1/admin/content/:locale/publish` — Jadikan draft sebagai versi published
- `DELETE /api/v1/admin/content/:locale/draft` — Buang draft, kembali ke versi published
- `GET /api/v1/admin/content/:locale/versions` — Riwayat versi published (metadata saja)
- `POST /api/v1/admin/content/:locale/versions/:version/restore` — Muat versi lama ke draft (tidak langsung published)

Skema request/response, versi, dan konflik ada di 4.1.

Cakupan `PATCH` (hanya kunci di tabel ini yang diterima; kunci lain, termasuk `items`, `logos`, dan `testimonials`, ditolak dengan `VALIDATION_ERROR`):

| Kunci | Isi yang dikelola |
|---|---|
| `homeLabel`, `headerCta` | seluruh nilai |
| `seo` | `title`, `description`, `ogTitle`, `ogDescription`, `ogImageMediaId`, `ogImageAlt` (respons publik mengembalikan `ogImageUrl` hasil resolve dari `ogImageMediaId`) |
| `hero`, `introduction`, `capabilities`, `whyTerang`, `contactCtaSection` | seluruh nilai, kecuali `contactCtaSection.ctaUrl` (turunan dari settings) |
| `navigation`, `language` | seluruh nilai |
| `footer` | `navigationLabel`, `navigation[].label`, `contactTitle`, `socialLabel`, `copyright`, `tagline` (`contact` dan `socialLinks` dari settings) |
| `services` | `label`, `heading`, `bodyDesktop`, `bodyCompact`, `explore`, `detail` (tanpa `items`) |
| `selectedProjects` | `eyebrow`, `heading`, `viewAll` (tanpa `items`) |
| `clientsTrust` | `eyebrow`, `heading`, `introduction`, `logosLabel`, `note` (tanpa `logos`, `testimonials`) |
| `projectGallery` | `eyebrow`, `heading`, `previous`, `next`, `close`, `placeholder` (tanpa `items`) |

### 3.3 Manajemen Layanan (`Services`)
- `GET /api/v1/admin/services` — List semua layanan (termasuk draft)
- `POST /api/v1/admin/services` — Tambah layanan baru (mendukung terjemahan `id` dan `en`)
- `PUT /api/v1/admin/services/:id` — Update layanan
- `DELETE /api/v1/admin/services/:id` — Hapus layanan
- `PATCH /api/v1/admin/services/reorder` — Ubah urutan tampilan (`orderedIds: string[]`)

### 3.4 Manajemen Proyek (`Projects`)
- `GET /api/v1/admin/projects` — List semua proyek
- `POST /api/v1/admin/projects` — Tambah proyek baru
- `PUT /api/v1/admin/projects/:id` — Update detail proyek
- `DELETE /api/v1/admin/projects/:id` — Hapus proyek
- `PATCH /api/v1/admin/projects/reorder` — Ubah urutan proyek

### 3.5 Manajemen Galeri Proyek (`Gallery`)
- `GET /api/v1/admin/gallery` — List semua foto galeri (termasuk draft). Filter opsional: `isPublished`, `isPlaceholder`
- `GET /api/v1/admin/gallery/:id` — Detail satu foto beserta semua terjemahan
- `POST /api/v1/admin/gallery` — Tambah foto
- `PUT /api/v1/admin/gallery/:id` — Update foto
- `DELETE /api/v1/admin/gallery/:id` — Hapus foto dari galeri (file di media tidak ikut terhapus)
- `PATCH /api/v1/admin/gallery/reorder` — Ubah urutan (`orderedIds: string[]`); BE memberi `order` berkelipatan 10 sesuai urutan

**Body `POST` / `PUT`:**
```json
{
  "mediaId": "med_01",
  "objectPosition": "50% 30%",
  "order": 130,
  "isPlaceholder": false,
  "isPublished": true,
  "translations": {
    "id": {
      "title": "Konser arena",
      "alt": "Sorot cahaya keemasan menyapu panggung merah di hadapan penonton konser",
      "description": null
    },
    "en": {
      "title": "Arena concert",
      "alt": "Golden beams sweep a red stage over an arena concert crowd",
      "description": null
    }
  }
}
```
Aturan:
- `mediaId` wajib dan harus merujuk file hasil `POST /admin/media`.
- `translations.id` dan `translations.en` wajib; `title` dan `alt` wajib terisi di keduanya, `description` opsional.
- `order` opsional; jika kosong, ditaruh di urutan terakhir.
- `objectPosition` opsional, format CSS `object-position` (default `50% 50%`).
- Error validasi memakai `VALIDATION_ERROR` dengan `details` per field.

### 3.6 Manajemen Klien & Testimoni
- `PATCH /api/v1/admin/clients/reorder` — Ubah urutan logo klien (`orderedIds: string[]`)
- `POST /api/v1/admin/clients` — Tambah logo klien (`name`, `mediaId`, `alt`, `width`, `order`, dengan flag `isApproved`)
- `PUT /api/v1/admin/clients/:id` — Update/approve logo klien
- `DELETE /api/v1/admin/clients/:id` — Hapus logo klien
- `PATCH /api/v1/admin/testimonials/reorder` — Ubah urutan testimoni (`orderedIds: string[]`)
- `POST /api/v1/admin/testimonials` — Tambah testimoni
- `PUT /api/v1/admin/testimonials/:id` — Update/approve testimoni
- `DELETE /api/v1/admin/testimonials/:id` — Hapus testimoni

Semua endpoint reorder menerima `{ "orderedIds": ["id-1", "id-2"] }` dan dapat dipakai admin/editor. ID duplikat menghasilkan `422 VALIDATION_ERROR`; ID yang tidak dikenal menghasilkan `404 NOT_FOUND`. ID yang dikirim ditempatkan di awal sesuai urutan request; ID lain mempertahankan urutan relatifnya setelah itu. Backend menormalisasi seluruh rank menjadi kelipatan 10 dalam satu transaksi, dengan urutan tie-breaker berdasarkan ID sebelum perubahan.

### 3.7 Manajemen Media / Aset Gambar
Untuk mengganti foto placeholder (Hero, Introduction, Capabilities, Projects, Gallery, Clients, Contact CTA).

- `GET /api/v1/admin/media` — Daftar media untuk admin dan editor. Query opsional: `page` (default 1), `limit` (default 20, maksimal 100), `folder`, dan `search` (1–120 karakter setelah trim). `page` dan `limit` harus bilangan bulat positif. `search` mencari substring literal tanpa membedakan huruf besar/kecil pada ID, URL publik, atau MIME. Urutan `createdAt DESC, id DESC`.
- `GET /api/v1/admin/media/:id` — Detail untuk admin dan editor. ID yang tidak ditemukan menghasilkan `404 NOT_FOUND`.
- `POST /api/v1/admin/media` — Upload untuk admin dan editor (`multipart/form-data`, field `file`, `folder`) → `201` dengan `id`, `url`, `width`, `height`, `mimeType`.
  - `folder`: `hero` | `introduction` | `capabilities` | `projects` | `gallery` | `clients` | `contact`
- `DELETE /api/v1/admin/media/:id` — Khusus admin. Mengembalikan `200` dengan `data.deleted: true`. Media yang direferensikan oleh koleksi, draft, konten published, atau snapshot riwayat menghasilkan `409 MEDIA_IN_USE` dengan lokasi referensi pada `error.details`. ID yang tidak ditemukan menghasilkan `404 NOT_FOUND`.

DTO daftar dan detail memuat `id`, `url`, `mimeType`, `size` (byte), `width`, `height`, `folder`, dan `createdAt`. Nama asli file tidak tersimpan. Segmen terakhir URL bisa dipakai sebagai nama aset. Respons daftar memuat array pada `data` dan `meta.pagination` berisi `page`, `limit`, `total`, dan `totalPages`. Hasil kosong memakai `data: []` dan `totalPages: 0` jika totalnya nol. Query invalid menghasilkan `422 VALIDATION_ERROR` pada field terkait. Rute memakai autentikasi Bearer dan aturan peran standar.

Upload memeriksa format dan mendekode JPEG, PNG, WebP, AVIF, atau GIF. MIME harus sesuai dengan format yang terdeteksi. Ukuran file mengikuti `MEDIA_MAX_BYTES` (default 10 MiB). Batas gambar adalah 8192 piksel per sisi, 256 frame, dan 33.554.432 piksel total. Format tidak sesuai, file rusak, atau batas terlampaui menghasilkan `422 VALIDATION_ERROR`.

Penyimpanan referensi mengunci aset selama transaksi. Jika penghapusan menang lebih dahulu, referensi baru ke aset tersebut ditolak dengan `422 VALIDATION_ERROR`. Jika referensi sudah tersimpan, penghapusan ditolak dengan `409 MEDIA_IN_USE`. Konflik transaksi database yang dapat dicoba ulang menghasilkan `409 CONFLICT`. Upload yang terkelola berhenti dapat diakses dari origin setelah baris media dihapus. Cleanup file berlangsung setelah commit dan dapat memerlukan rekonsiliasi operator. Cache yang sudah tersimpan di luar origin mengikuti kebijakan cache layanan tersebut.

### 3.8 Pengaturan Situs & Kontak (`Settings`)
Mengelola kontak footer, sosial media, dan teks pembuka WhatsApp untuk tombol CTA.

- `GET /api/v1/admin/settings` — Ambil pengaturan beserta semua terjemahan
- `PUT /api/v1/admin/settings` — Update pengaturan

**Body `PUT`:**
```json
{
  "contact": {
    "email": "Workboxradio@gmail.com",
    "phone": "+62 813-1863-5758",
    "whatsappNumber": "6281318635758"
  },
  "socialLinks": [
    { "platform": "instagram", "label": "@officialtele.id", "url": "https://www.instagram.com/officialtele.id/" }
  ],
  "whatsappCta": {
    "translations": {
      "id": { "prefilledText": "Halo Terang, saya ingin mendiskusikan acara." },
      "en": { "prefilledText": "Hello Terang, I'd like to discuss an event." }
    }
  }
}
```
Aturan:
- `whatsappNumber`: hanya digit dengan kode negara, tanpa `+`, spasi, atau tanda hubung (contoh `6281318635758`).
- `email`: format email valid.
- `socialLinks[].platform`: `instagram` | `linkedin` | `youtube` | `tiktok` | `facebook` | `x`; `url` wajib `https://`.
- `prefilledText` wajib di `id` dan `en`.
- Perubahan settings langsung berlaku (tanpa draft) dan memicu revalidate (lihat 4.3).

### 3.9 Manajemen Pengguna (khusus `admin`)
- `GET /api/v1/admin/users` — List pengguna. Query: `role` (`admin` | `editor`), `status` (`active` | `invited` | `disabled`), `page` dan `limit` (bilangan bulat positif; default 1 dan 20; `limit` di atas 100 dibatasi menjadi 100). Parameter tunggal berulang atau nilai invalid menghasilkan `422 VALIDATION_ERROR`; hasil kosong memberi `totalPages: 0`. Urutan stabil `createdAt DESC, id ASC`.
- `POST /api/v1/admin/users` — Tambah pengguna: body `{ "name", "email", "role" }` → `201`, akun berstatus `invited`, BE mengirim email undangan (berlaku 72 jam)
- `POST /api/v1/admin/users/:id/resend-invite` — Kirim ulang undangan (hanya untuk status `invited`)
- `PATCH /api/v1/admin/users/:id` — Ubah `name`, `role`, atau `status` (`active` | `disabled`)

**Objek pengguna:**
```json
{
  "id": "usr_01",
  "name": "Nama User",
  "email": "user@example.com",
  "role": "editor",
  "status": "active",
  "lastLoginAt": "2026-11-30T13:00:00Z",
  "createdAt": "2026-11-01T08:00:00Z"
}
```

Aturan:
- Tidak ada `DELETE`: akun cukup dinonaktifkan agar `updatedBy` dan `publishedBy` pada riwayat konten tetap menunjuk ke pengguna yang valid.
- Mengubah `role` atau menonaktifkan akun mencabut semua sesi pengguna itu.
- Admin tidak boleh mengubah `role` atau `status` akunnya sendiri: `403 CANNOT_MODIFY_SELF`.
- Perubahan status ke `active` mengaktifkan kembali akun yang sudah menyelesaikan undangan. Untuk undangan yang belum diterima, aktivasi dilakukan melalui `accept-invite`.
- Harus selalu ada minimal satu admin dengan status `active`: `409 LAST_ADMIN`.
- Email harus unik: `409 EMAIL_EXISTS`.
- Admin pertama dibuat lewat seed atau CLI saat deploy, bukan lewat endpoint.

---

## 4. Alur Publikasi, Preview & Revalidate

### 4.1 Model Publikasi

| Data | Cara kerja |
|---|---|
| Teks statis per locale (`/admin/content/:locale`, termasuk `seo`) | Draft dan published terpisah, berversi. `PATCH` hanya mengubah draft; tampil di website setelah `publish`. Tiap locale dipublikasikan sendiri-sendiri. |
| Koleksi (services, projects, gallery, clients, testimonials) | Per item lewat `isPublished`. Perubahan berlaku saat disimpan, tanpa draft terpisah. Item `isPublished: false` hanya terlihat di preview. |
| Settings (kontak, sosial media, teks WhatsApp) | Langsung berlaku saat disimpan. |

**Versi:** `draftVersion` naik 1 setiap draft berubah (`PATCH`, pembuangan draft, `restore`). `publishedVersion` adalah nilai `draftVersion` saat `publish` dilakukan, sehingga nomor versi published tidak harus berurutan.

**`GET /api/v1/admin/content/:locale`**
```json
{
  "success": true,
  "data": {
    "draft": { "seo": {}, "hero": {}, "footer": {} },
    "published": { "seo": {}, "hero": {}, "footer": {} },
    "status": {
      "draftVersion": 13,
      "publishedVersion": 11,
      "hasUnpublishedChanges": true,
      "updatedAt": "2026-11-30T13:00:00Z",
      "updatedBy": "usr_01",
      "publishedAt": "2026-11-29T09:00:00Z",
      "publishedBy": "usr_01"
    }
  }
}
```
`draft` dan `published` hanya memuat teks statis sesuai tabel 3.2 (tanpa item koleksi).

**`PATCH /api/v1/admin/content/:locale`**
```json
{
  "baseVersion": 13,
  "content": {
    "seo": {
      "title": "...",
      "description": "...",
      "ogTitle": null,
      "ogDescription": null,
      "ogImageMediaId": "med_20",
      "ogImageAlt": "..."
    }
  }
}
```
- Kunci tingkat atas yang dikirim **menggantikan seluruh isi** kunci itu; kunci yang tidak dikirim tidak berubah.
- `baseVersion` wajib dan harus sama dengan `draftVersion` saat ini. Jika tidak, respons `409 VERSION_CONFLICT` dengan `error.details[0].currentVersion`, supaya dua editor tidak saling menimpa.
- Objek draft boleh belum lengkap. Field dan tipe yang dikirim tetap divalidasi, termasuk referensi media. Field ID gambar boleh dihilangkan atau bernilai `null`. URL gambar lama tetap didukung sebagai fallback.
- Respons `200`: `{ "draftVersion": 14, "hasUnpublishedChanges": true }`.

**`POST /api/v1/admin/content/:locale/publish`**
```json
{ "baseVersion": 14 }
```
- `baseVersion` wajib sama dengan `draftVersion`, agar yang dipublikasikan adalah draft yang sedang dilihat editor.
- Sebelum publish, BE memeriksa semua kunci di tabel 3.2 terisi lengkap untuk locale itu (`ogTitle` dan `ogDescription` boleh `null`). Jika ada yang kosong: `422 INCOMPLETE_CONTENT` dengan daftar path field di `details`.
- Jika draft sama dengan published: `409 NOTHING_TO_PUBLISH`.
- Jika request lain memublikasikan draft yang sama terlebih dahulu, respons `409 NOTHING_TO_PUBLISH`. Jika versi draft berubah atau snapshot lain sudah memakai nomor versi itu, respons `409 VERSION_CONFLICT`. Snapshot riwayat yang sudah ada tidak ditimpa.
- Respons `200`: `{ "publishedVersion": 14, "publishedAt": "2026-11-30T13:05:00Z" }`, lalu BE mengirim revalidate `content.published` (4.3).

**`DELETE /api/v1/admin/content/:locale/draft`** — draft diganti isi versi published; `draftVersion` tetap naik. Klien dapat mengirim query `baseVersion` agar operasi hanya berlaku untuk draft yang sedang ditampilkan. Tanpa query ini, server memakai versi yang dibaca saat memproses request. Jika draft atau snapshot published berubah sebelum operasi tersimpan, server mengembalikan `409 VERSION_CONFLICT`.

**`GET /api/v1/admin/content/:locale/versions`** — query `limit` (default 20, maksimal 50). Mengembalikan `[{ "version": 11, "publishedAt": "...", "publishedBy": "usr_01" }]`, terbaru dulu.

**`POST /api/v1/admin/content/:locale/versions/:version/restore`** — body `{ "baseVersion": 14 }`. Isi versi tersebut dimuat ke draft; tetap perlu `publish` agar tampil.

### 4.2 Preview Draft

- `POST /api/v1/admin/preview-token` — body `{ "locale": "id" }` → `{ "token": "...", "expiresAt": "..." }`. Token ditandatangani, berlaku 15 menit, hanya-baca, dan tidak bisa dipakai ke endpoint `/admin`.
- Frontend membuka `/api/preview?token=...&locale=id`, yang mengaktifkan Draft Mode Next.js dan menyimpan token di cookie `httpOnly`. Selama Draft Mode aktif, semua fetch ke BE menyertakan header `X-Preview-Token`. `/api/preview/exit` mematikannya.
- Dengan token valid, endpoint publik mengembalikan teks draft, item `isPublished: false`, `meta.preview: true`, dan `Cache-Control: no-store`.
- Token tidak valid atau kedaluwarsa: `401 INVALID_PREVIEW_TOKEN`. BE tidak diam-diam jatuh ke data published.

### 4.3 Revalidate (BE → Frontend)

BE memanggil route handler Next.js `POST {SITE_URL}/api/revalidate` setiap ada perubahan yang tampil di website.

**Header:**
- `Content-Type: application/json`
- `X-Signature: sha256=<hex>` — HMAC-SHA256 dari body mentah dengan secret `REVALIDATE_SECRET` (dipakai bersama oleh BE dan frontend)

**Body:**
```json
{
  "event": "content.published",
  "locales": ["id"],
  "tags": ["content"],
  "timestamp": "2026-11-30T13:05:00Z"
}
```

| `event` | Dipicu oleh | `tags` | `locales` |
|---|---|---|---|
| `content.published` | `POST .../publish` | `content` | locale yang dipublikasikan |
| `collection.changed` | create, update, delete, atau reorder pada services, projects, gallery, clients, testimonials | `content` + satu dari `services`, `projects`, `gallery`, `clients-trust` | semua |
| `settings.changed` | `PUT /admin/settings` | `content`, `settings` | semua |

**Perilaku frontend:**
- Verifikasi `X-Signature` dengan pembanding konstan-waktu. Tolak `timestamp` yang lebih tua dari 5 menit.
- Jalankan `revalidateTag` untuk tiap tag dan `revalidatePath('/{locale}')` untuk tiap locale.
- Respons `200 { "revalidated": true, "now": 1764507900000 }`; `401` jika signature atau timestamp tidak valid; `400` jika body tidak valid.
- Fetch ke BE memakai `next: { tags: [...] }` sesuai endpoint: `/content` → `content`, `/services` → `services`, `/projects` → `projects`, `/gallery` → `gallery`, `/clients-trust` → `clients-trust`, `/settings` → `settings`. Tambahkan `revalidate: 3600` sebagai pengaman jika webhook gagal.

**Perilaku BE:** jika respons bukan 2xx atau timeout, ulangi maksimal 3 kali (jeda 1 detik, 5 detik, 30 detik). Kegagalan dicatat di log dan tidak membatalkan publish.

### 4.4 Kode Error Alur Publikasi

| HTTP | `code` | Kapan |
|---|---|---|
| 401 | `INVALID_PREVIEW_TOKEN` | Token preview tidak valid atau kedaluwarsa |
| 409 | `VERSION_CONFLICT` | Versi yang diharapkan tidak cocok dengan status konten saat ini; `error.details[0].currentVersion` berisi versi draft terbaru |
| 409 | `NOTHING_TO_PUBLISH` | Draft tidak berbeda dari versi published |
| 422 | `INCOMPLETE_CONTENT` | Ada field wajib kosong saat publish; `details` berisi daftar path field |

---

## 5. Catatan Integrasi dengan Frontend Saat Ini

1. **Seed Data Awal:** Struktur di `locales/id.json` dan `locales/en.json` dapat langsung dijadikan data *seed* awal di database BE. Data yang saat ini ada di kode juga perlu di-seed: metadata SEO di `app/[locale]/layout.tsx`, item galeri di `data/projectGallery.ts`, kontak dan sosial media di `sections/Footer.tsx`, dan nomor WhatsApp serta teks pembuka di `sections/ContactCta.tsx`. Logo demo di `sections/ClientsTrust.tsx` adalah merek pihak ketiga dan **tidak** di-seed sebagai klien.
2. **Fallback:** Selama masa transisi, `lib/i18n.ts` dapat mem-fetch `GET /api/v1/content?locale=...` dengan fallback ke JSON lokal jika API belum tersedia. Karena bentuk `/content` sama dengan `getDictionary`, komponen tidak perlu diubah.
3. **Cache & Revalidation:** Lihat 4.3. Fetch di frontend wajib memakai `next: { tags: [...] }` agar `revalidateTag` bekerja, dan route `/api/revalidate` perlu dibuat di Next.js.
4. **Kontak lewat WhatsApp:** Tidak ada endpoint inquiry atau form. Jika nanti dibutuhkan, endpoint `POST /api/v1/inquiries` dan manajemen leads dapat ditambahkan kembali.
5. **Email:** undangan pengguna dan reset password membutuhkan layanan pengiriman email (SMTP atau provider) di BE.
