# API Contract — Backend & CMS Website TERANG

> **Status Phase 00.4:** Kontrak di dokumen ini telah dicocokkan dengan route handler, schema, helper, seed, dan regression suite yang ada pada commit `c9f5d2e`. Bagian “Integrasi landing page untuk Phase 01” dan “Limitasi terverifikasi” mencatat batas yang belum diimplementasikan. Jika contoh lama bertentangan dengan tabel perilaku terverifikasi pada §6–§12, gunakan tabel terverifikasi.

Dokumen ini menjadi acuan kontrak API untuk pengembangan Backend (BE) dan CMS agar konten website **TERANG** (yang saat ini masih statis di `locales/id.json` dan `locales/en.json`) dapat dikelola secara dinamis.

---

## 1. Informasi Umum

- **Base URL (contoh):** `/api/v1`
- **Format Data:** `application/json` (kecuali upload media menggunakan `multipart/form-data`)
- **Dukungan Bahasa (`locale`):** `id` | `en` (mengacu pada `types/i18n.ts`)
- **Autentikasi Admin/CMS:** Bearer Token (`Authorization: Bearer <access_token>`); hanya ada dua peran, `admin` dan `editor` (lihat 3.1)
- **Kontak pengunjung:** lewat link WhatsApp (tombol "MULAI PROYEK" dan footer). Tidak ada form inquiry dan tidak ada penyimpanan pesan masuk di BE.

### Prinsip Bentuk Data

`GET /api/v1/content` mengembalikan gabungan teks statis, koleksi, settings, dan URL media. Bentuknya dirancang untuk section halaman, tetapi **tidak identik** dengan `getDictionary(locale)` saat ini. Contoh perbedaan yang perlu diadaptasi pada Phase 01: `footer.navigation` di API berupa `{id,label}[]`, sedangkan dictionary lokal berupa `string[]`; media koleksi bernama `imageUrl`/`logoUrl`, sedangkan komponen memakai path lokal atau properti `image`; beberapa kontak dan CTA yang masih hard-coded di komponen belum memakai settings API. Endpoint section publik memakai bentuk DTO section yang sama dengan section terkait di `/content`, tetapi query seperti filter `featured` dapat membuat item set berbeda.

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

Endpoint publik content/collection secara normal memakai static content published dan koleksi `isPublished: true`; klien/testimoni juga selalu mensyaratkan `isApproved: true`. Settings tidak memiliki status publikasi dan selalu memakai nilai tersimpan saat ini. Dengan token preview yang valid (lihat 4.2), endpoint content/collection memakai draft dan dapat menyertakan item belum published, dengan `meta.preview: true` dan `Cache-Control: no-store`. Preview tidak melewati approval clients/testimonials.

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
        { "title": "ARAHAN KREATIF", "description": "..." }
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
          "logoUrl": "https://cdn.example.com/logos/client-01.png",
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
- `footer.navigation[].id` memetakan ke anchor `#work`, `#services`, `#about`, `#contact`. Integrasi frontend yang ada masih menyusun footer navigation menurut indeks; Phase 01 harus mengubahnya menjadi mapping berbasis `id`.
- `contactCtaSection.ctaUrl` dan `footer.contact.whatsappUrl` dibentuk BE dari `settings` (lihat 2.6). Label tombol tetap `hero.contactCta`.
- `isPlaceholder: true` berarti foto masih sementara; frontend menampilkan `projectGallery.placeholder`.
- `seo` dirancang untuk dipakai `generateMetadata`; pada implementasi sekarang `app/[locale]/layout.tsx` masih memakai metadata hard-coded. `ogTitle` dan `ogDescription` dapat `null`; adaptor Phase 01 dapat memakai `title` dan `description` sebagai fallback. Canonical dan `hreflang` tetap dibentuk frontend dari locale dan URL situs.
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
        "logoUrl": "https://cdn.example.com/logos/client-01.png",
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
Backend source of truth untuk kontak footer dan CTA WhatsApp setelah Phase 01 integrasi; saat ini `sections/Footer.tsx` dan `sections/ContactCta.tsx` masih menggunakan nilai hard-coded lokal.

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
- `POST /api/v1/auth/logout` — body `{ "refreshToken" }`; token yang dikenal dan dimiliki user mencabut keluarga sesi dan semua penerusnya. Request authenticated yang tokennya tidak cocok tetap mengembalikan sukses tanpa target yang dicabut. Pasangan access token yang belum kedaluwarsa dan refresh token dari sesi yang sama tetap dapat menyelesaikan logout jika rotasi sudah menang terlebih dahulu. Pasangan ini hanya berlaku untuk logout.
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

Contoh untuk service reorder (semua ID harus sudah ada):

```http
PATCH /api/v1/admin/services/reorder
Authorization: Bearer <access_token>
Content-Type: application/json
```

```json
{"orderedIds":["existing-service-b","existing-service-a"]}
```

```json
{"success":true,"data":{"reordered":true},"meta":{"timestamp":"2026-12-07T00:00:00.000Z"}}
```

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

- `POST /api/v1/admin/preview-token` — body `{ "locale": "id" }` → `{ "token": "...", "expiresAt": "..." }`. Token ditandatangani dengan `AUTH_SECRET`, berlaku 15 menit, hanya-baca, dan tidak bisa dipakai ke endpoint `/admin`.
- Frontend membuka `/api/preview?token=...&locale=id`, yang mengaktifkan Draft Mode Next.js dan menyimpan token pada cookie `terang_preview_token`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=900`, dan `Secure` hanya di production. Next.js juga mengelola cookie Draft Mode. Route mengembalikan redirect 307 ke `/{locale}`. Selama Draft Mode aktif, fetch ke BE yang ingin menampilkan draft harus menyertakan header `X-Preview-Token`. `/api/preview/exit` mematikan Draft Mode dan menghapus cookie; locale invalid saat exit fallback ke `id`.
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

Schema receiver: `event` salah satu tiga nilai tabel di bawah; `locales` array nonempty dari `id|en`; `tags` array nonempty berisi string nonempty; `timestamp` ISO datetime dengan timezone offset. Receiver tidak memakai nonce/replay cache; timestamp membatasi replay window dan revalidation sendiri idempotent.

| `event` | Dipicu oleh | `tags` | `locales` |
|---|---|---|---|
| `content.published` | `POST .../publish` | `content` | locale yang dipublikasikan |
| `collection.changed` | create, update, delete, atau reorder pada services, projects, gallery, clients, testimonials | `content` + satu dari `services`, `projects`, `gallery`, `clients-trust` | semua |
| `settings.changed` | `PUT /admin/settings` | `content`, `settings` | semua |

**Perilaku route penerima frontend:**
- Verifikasi `X-Signature` pada raw body dengan pembanding konstan-waktu. Tolak timestamp lebih tua dari 5 menit atau lebih dari 1 menit di masa depan.
- Jalankan `revalidateTag` untuk tiap tag dan `revalidatePath('/{locale}')` untuk tiap locale.
- Respons `200 { "revalidated": true, "now": 1764507900000 }`; `401` jika signature atau timestamp tidak valid; `400` jika body tidak valid.
- Untuk integrasi Phase 01, fetch ke BE dapat memakai `next: { tags: [...] }` sesuai endpoint: `/content` → `content`, `/services` → `services`, `/projects` → `projects`, `/gallery` → `gallery`, `/clients-trust` → `clients-trust`, `/settings` → `settings`. `revalidate: 3600` adalah opsi fallback consumer, bukan konfigurasi yang sudah dipakai landing page saat ini.

**Perilaku BE:** jika respons bukan 2xx atau timeout, ulangi maksimal 3 kali (jeda 1 detik, 5 detik, 30 detik). Kegagalan dicatat di log dan tidak membatalkan publish.

### 4.4 Kode Error Alur Publikasi

| HTTP | `code` | Kapan |
|---|---|---|
| 401 | `INVALID_PREVIEW_TOKEN` | Token preview tidak valid atau kedaluwarsa |
| 409 | `VERSION_CONFLICT` | Versi yang diharapkan tidak cocok dengan status konten saat ini; `error.details[0].currentVersion` berisi versi draft terbaru |
| 409 | `NOTHING_TO_PUBLISH` | Draft tidak berbeda dari versi published |
| 422 | `INCOMPLETE_CONTENT` | Ada field wajib kosong saat publish; `details` berisi daftar path field |

---

## 5. Integrasi landing page untuk Phase 01

Halaman saat ini **belum mengonsumsi API backend**. `app/[locale]/page.tsx` memanggil `getDictionary(locale)` dari `locales/id.json` atau `locales/en.json`; beberapa section juga memakai path gambar lokal atau data hard-coded. Tabel berikut memetakan sumber aktual ke API target, bukan menyatakan integrasi sudah dibuat.

| Bagian halaman / aktual | Sumber saat ini | Endpoint dan DTO target | Adaptasi Phase 01 |
|---|---|---|---|
| Header, navigasi, tombol CTA, locale switch | `homeLabel`, `headerCta`, `navigation`, `language` dari dictionary | `/content`: `homeLabel`, `headerCta`, `navigation`, `language` | `navigation.items` API berbentuk objek `{id,label}` seperti dictionary; header desktop/mobile dapat memakai data tersebut. Logo tetap aset lokal. Locale switcher tetap mengubah route `/id`/`/en`; endpoint memakai query `locale`. |
| Hero | `dictionary.hero`; H1 “WE SHAPE THE LIGHT.” hard-coded; gambar di `HeroMedia.tsx` masih `/assets/hero/...` | `/content.hero`: eyebrow/body/CTA/captions/annotations, alt, `imageUrl` hasil resolusi `imageMediaId` | API tidak memiliki field heading H1; bila heading perlu editable, keputusan model/contract diperlukan di fase berikutnya. Ganti sumber gambar pada `HeroMedia`; pertahankan varian desktop/tablet/mobile atau sepakati strategi satu URL responsif. API juga menyertakan `imageUrl` legacy fallback atau `null`. |
| Introduction | `dictionary.introduction`; gambar di `IntroductionImage.tsx` hard-coded dengan `alt=""` | `/content.introduction`: teks dan `imageUrl` | DTO dan static content schema tidak menyediakan `imageAlt` untuk Introduction. Adaptor mengganti URL; jangan mengharapkan alt dari API. Komponen saat ini memperlakukan gambar sebagai dekoratif. |
| Services | `dictionary.services`; empat gambar di `ServicesCards.tsx` ditentukan berdasarkan index | `/content.services` atau `/services`: teks section dan `items[]` dari koleksi | API item berisi `id`, `order`, `title`, `descriptionDesktop`, `descriptionCompact`, `capabilities`; tidak ada URL gambar layanan. Jangan mengasumsikan server menyediakan gambar kartu. Detail modal memakai `capabilities`. |
| Project gallery / carousel | `data/projectGallery.ts`, gambar placeholder lokal | `/content.projectGallery` atau `/gallery`: item `imageUrl`, `alt`, `title`, `description` (dapat `null`), `objectPosition`, `order`, `isPlaceholder` | Adapter: `imageUrl → image`, `isPlaceholder → placeholder`, `description: null → undefined`; teruskan `objectPosition`. Placeholder API dan lokal harus dipilih satu sumbernya. |
| Clients & trust | Teks dari dictionary; logo demo merek pihak ketiga di `ClientsTrust.tsx`; komponen saat ini tidak merender testimonial API | `/content.clientsTrust` atau `/clients-trust`: logo dan testimoni yang published serta approved | Ganti demo marks dengan logo dari API hanya setelah persetujuan; implement rendering testimonial bila diinginkan. API menyaring `isApproved` dan, di public mode, `isPublished`; token preview tetap tidak menampilkan item yang belum approved. |
| Selected projects | Copy dictionary; gambar dan layout empat kartu hard-coded pada `SelectedProjects.tsx` | `/content.selectedProjects.items` berisi proyek featured; jika tidak ada featured, fallback ke semua proyek published. `/projects` mengembalikan proyek published, filter `featured=true|false` | API item memiliki `imageUrl`, `imageAlt`, title/category/annotation dan slug. Komponen saat ini memakai gambar lokal berdasarkan index; buat adapter dan jangan bergantung pada urutan untuk identitas proyek. Endpoint `/projects?featured=true` tidak menerapkan fallback featured yang dipakai `/content`. |
| Capabilities | Copy dictionary; `Capabilities.tsx` memakai gambar lokal | `/content.capabilities`: `stages` berisi `title` dan `description`, `imageAlt`, `imageUrl` | `stages` tidak memiliki field `order`. Urutan array pada dictionary/static content adalah urutan render; komponen menomori berdasarkan indeks. Jangan mengirim atau mengharapkan `stages[].order`. |
| Why TERANG | `dictionary.whyTerang` | `/content.whyTerang` | Struktur kolom dan teks berasal dari static content; tidak ada endpoint terpisah. |
| Contact CTA | Copy dictionary, gambar dan URL WhatsApp hard-coded | `/content.contactCtaSection` dan `/settings` | Gunakan `ctaUrl` yang sudah dibentuk backend untuk locale; label tombol tetap `hero.contactCta`. Gambar `imageUrl` tersedia pada content API tetapi komponen sekarang memakai aset lokal. |
| Footer | Teks dictionary, kontak dan Instagram hard-coded di `Footer.tsx` | `/content.footer` + `/settings` | `footer.navigation` API adalah `{id,label}[]`; lokal saat ini `string[]`. Gunakan `id` sebagai anchor, bukan indeks array. `footer.contact` dari API berisi email, phone, whatsappUrl; socialLinks berasal dari settings. |
| SEO / Open Graph | Metadata hard-coded di `app/[locale]/layout.tsx` | `/content.seo`: title, description, optional ogTitle/ogDescription, `ogImageUrl`, `ogImageAlt` | Integrasikan ke `generateMetadata`; fallback og title/description ke title/description jika null. Canonical dan `hreflang` tetap tanggung jawab routing/frontend. |

### Persyaratan adaptor, fallback, dan cache

- Bentuk DTO API **tidak identik** dengan tipe `getDictionary`; implementasikan tipe/adaptor dan validasi kontrak di frontend sebelum mengganti sumber lokal.
- Gunakan fallback lokal hanya saat request gagal (network/timeout, non-2xx, atau envelope/DTO tidak valid); catat kegagalan secara aman dan jangan menyamarkannya sebagai respons backend yang sukses. Koleksi kosong dengan respons valid adalah hasil sah: render keadaan kosong, jangan menggantinya dengan demo content.
- Jangan memakai fallback lokal untuk memulihkan logo klien pihak ketiga yang tidak approved. Demo marks di `ClientsTrust.tsx` adalah aset ilustratif lokal, bukan data klien; jangan bawa ke fallback konten CMS.
- `imageUrl: null` atau referensi media yang sengaja dihapus bukan kegagalan request. Perlakukan sebagai tidak ada gambar dan jangan menampilkan gambar lama dari fallback; hormati flag placeholder bila tersedia. Fallback gambar hanya boleh dipakai untuk kegagalan API yang terdeteksi, bukan nilai null yang valid.
- Untuk preview, kegagalan, token tidak valid/kedaluwarsa, locale mismatch, atau respons tanpa `meta.preview: true` harus menghentikan tampilan preview dan menampilkan error/keluar dari preview. Jangan diam-diam menampilkan published content atau data lokal seolah preview draft berhasil.
- Untuk respons API valid selain preview, hindari render field `null` sebagai string.
- Media statis dan koleksi menggunakan public URL dari API. Pastikan domain `MEDIA_BASE_URL` diizinkan konfigurasi image loader Next.js bila memakai `next/image`; saat ini banyak gambar masih import/path lokal.
- Gunakan tag cache per endpoint sesuai §4.3, tetapi landing page saat ini belum memakai tag fetch backend dan belum menerima cache webhook backend.
- Metadata dan gambar OG harus diuji per locale; `generateMetadata` sekarang tetap hard-coded.
- Jangan seed demo-logo merek pihak ketiga sebagai hubungan klien. Koleksi klien CMS hanya menampilkan record approved dan published.
- Shared settings (email, telepon, WhatsApp, sosial) tidak memiliki draft atau histori publikasi; perubahan langsung berlaku setelah PUT.

## 6. Inventaris endpoint terverifikasi

Semua endpoint `/api/v1` memakai envelope aplikasi. Route auxiliary `/api/preview` memakai redirect atau error JSON tanpa `meta`; `/api/revalidate` memakai body sukses ringkas tanpa `success/data/meta`; `/uploads/**` mengembalikan bytes, bukan JSON. Framework-generated method errors dapat berbeda seperti §7. Locale hanya `id` atau `en`. Semua route public `/api/v1` memerlukan query `locale` tunggal. Route admin yang menyebut admin/editor mengharuskan Bearer access token dan akun berstatus active.

| Method dan path | Akses | Request utama / validasi | Sukses dan data |
|---|---|---|---|
| `GET /api/v1/content` | Publik | `?locale=id|en`; opsional `X-Preview-Token` | 200; DTO gabungan static + collections + settings; metadata locale/preview. |
| `GET /api/v1/services` | Publik | `?locale=id|en`; preview opsional | 200; bagian services dan `items[]`. |
| `GET /api/v1/projects` | Publik | locale; `featured=true|false` opsional; preview opsional | 200; bagian selectedProjects; tanpa featured berarti semua proyek yang cocok published/preview; tidak ada fallback featured pada endpoint ini. |
| `GET /api/v1/gallery` | Publik | locale; preview opsional | 200; bagian projectGallery. |
| `GET /api/v1/clients-trust` | Publik | locale; preview opsional | 200; bagian clientsTrust; approved selalu wajib. |
| `GET /api/v1/settings` | Publik | locale; preview opsional | 200; contact, socialLinks, whatsappCta untuk locale. |
| `POST /api/v1/auth/login` | Publik | `{email,password}`; email valid, password nonempty | 200; access/refresh token, `expiresIn`, user. |
| `POST /api/v1/auth/refresh` | Publik | `{refreshToken}` nonempty | 200; token baru dan user; token lama sekali pakai. |
| `POST /api/v1/auth/forgot-password` | Publik | `{email}` valid | 202 `{accepted:true}` untuk email dikenal/tidak dikenal. |
| `POST /api/v1/auth/reset-password` | Publik | `{token,newPassword}`; password 12–128 karakter | 200 `{reset:true}`. |
| `POST /api/v1/auth/accept-invite` | Publik | `{token,password}`; password 12–128 karakter | 200 token pair dan user. |
| `GET /api/v1/auth/me` | Admin/editor | Bearer access token | 200; public user `{id,name,email,role,status,lastLoginAt,createdAt}`. |
| `POST /api/v1/auth/logout` | Admin/editor | Bearer + `{refreshToken}` | 200 `{loggedOut:true}`; token milik user revoke satu keluarga; token unknown/foreign menjadi no-op sukses. |
| `POST /api/v1/auth/logout-all` | Admin/editor | Bearer | 200 `{loggedOutAll:true}`; revoke semua sesi user. |
| `PATCH /api/v1/auth/password` | Admin/editor | `{currentPassword,newPassword}`; aturan password §8 | 200 `{updated:true}`; sesi lain dicabut. |
| `GET /api/v1/admin/content/:locale` | Admin/editor | Path locale `id|en` | 200 `{draft,published,status}`. |
| `PATCH /api/v1/admin/content/:locale` | Admin/editor | `{baseVersion,content}`; strict field validation §9 | 200 `{draftVersion,hasUnpublishedChanges}`. |
| `POST /api/v1/admin/content/:locale/publish` | Admin/editor | `{baseVersion}` | 200 `{publishedVersion,publishedAt}`; commit lalu revalidation. |
| `DELETE /api/v1/admin/content/:locale/draft` | Admin/editor | `baseVersion` query optional, single positive integer | 200 `{draftVersion,hasUnpublishedChanges:false}`. |
| `GET /api/v1/admin/content/:locale/versions` | Admin/editor | `limit` default 20, clamp maks 50 | 200 array metadata snapshot, newest first. |
| `POST /api/v1/admin/content/:locale/versions/:version/restore` | Admin/editor | positive version path; `{baseVersion}` | 200 draft version state; tidak publish. |
| `GET,POST /api/v1/admin/services` | Admin/editor | POST service schema §10 | GET 200 array; POST 201 service record. |
| `GET,PUT,DELETE /api/v1/admin/services/:id` | GET/PUT admin/editor; DELETE admin | PUT partial service schema | GET/PUT 200; DELETE 200 `{deleted:true}`. |
| `PATCH /api/v1/admin/services/reorder` | Admin/editor | `{orderedIds:string[]}` | 200 `{reordered:true}`. |
| `GET,POST /api/v1/admin/projects` | Admin/editor | POST project schema §10 | GET 200 array; POST 201 project. |
| `GET,PUT,DELETE /api/v1/admin/projects/:id` | GET/PUT admin/editor; DELETE admin | PUT partial project schema | GET/PUT 200; DELETE 200 `{deleted:true}`. |
| `PATCH /api/v1/admin/projects/reorder` | Admin/editor | `{orderedIds:string[]}` | 200 `{reordered:true}`. |
| `GET,POST /api/v1/admin/gallery` | Admin/editor | GET `isPublished=true|false`, `isPlaceholder=true|false` (single values); POST gallery schema §10 | GET 200 array; POST 201 record. Invalid/repeated filters 422. |
| `GET,PUT,DELETE /api/v1/admin/gallery/:id` | GET/PUT admin/editor; DELETE admin | PUT partial gallery schema | GET/PUT 200; DELETE 200 `{deleted:true}`. |
| `PATCH /api/v1/admin/gallery/reorder` | Admin/editor | `{orderedIds:string[]}` | 200 `{reordered:true}`. |
| `GET,POST /api/v1/admin/clients` | Admin/editor | POST schema §10; only admin may set approved true | GET 200; POST 201. |
| `GET,PUT,DELETE /api/v1/admin/clients/:id` | GET/PUT admin/editor; DELETE admin | PUT partial client schema | GET/PUT 200; DELETE 200 `{deleted:true}`. |
| `PATCH /api/v1/admin/clients/reorder` | Admin/editor | `{orderedIds:string[]}` | 200 `{reordered:true}`. |
| `GET,POST /api/v1/admin/testimonials` | Admin/editor | POST schema §10; only admin may set approved true | GET 200; POST 201. |
| `GET,PUT,DELETE /api/v1/admin/testimonials/:id` | GET/PUT admin/editor; DELETE admin | PUT partial testimonial schema | GET/PUT 200; DELETE 200 `{deleted:true}`. |
| `PATCH /api/v1/admin/testimonials/reorder` | Admin/editor | `{orderedIds:string[]}` | 200 `{reordered:true}`. |
| `GET,POST /api/v1/admin/media` | Admin/editor | GET query §12; POST multipart `file`,`folder` | GET 200 paginated safe DTO; POST 201 upload DTO. |
| `GET,DELETE /api/v1/admin/media/:id` | GET admin/editor; DELETE admin | `id` path | GET 200 DTO; DELETE 200 `{deleted:true}` or 409 `MEDIA_IN_USE`. |
| `GET,PUT /api/v1/admin/settings` | GET admin/editor; PUT admin | Full settings body §10 | 200 settings object; PUT applies immediately. |
| `GET,POST /api/v1/admin/users` | Admin | GET filters/pagination; POST `{name,email,role}` | GET 200 paginated public user array; POST 201 invited user. |
| `PATCH /api/v1/admin/users/:id` | Admin | Partial `{name?,role?,status?}`; at least one field | 200 public user; changes to role/status revoke sessions. |
| `POST /api/v1/admin/users/:id/resend-invite` | Admin | no body | 200 `{user,inviteExpiresAt}`; invited status only. |
| `POST /api/v1/admin/preview-token` | Admin/editor | `{locale:"id"|"en"}` | 200 `{token,expiresAt}`. Read-only preview credential. |
| `GET /api/preview` | Public browser flow | `token`, optional `locale` default `id` | Valid: 307 redirect to locale path and enable Draft Mode/cookies; invalid: 401 JSON `INVALID_PREVIEW_TOKEN`. |
| `GET /api/preview/exit` | Public browser flow | optional locale, invalid locale falls back `id` | 307 redirect and disable Draft Mode; delete preview token cookie. |
| `POST /api/revalidate` | Shared-secret webhook | Raw JSON + `X-Signature` | 200 `{revalidated:true,now}`; invalid signature 401, invalid body 400, invalid timestamp 401. |
| `GET /uploads/:folder/:filename` | Public managed asset | Managed generated upload path only | Image bytes with stored MIME, length, `nosniff`, revalidation cache headers; missing/unregistered files 404. Rewritten internally to `/api/media-file/...`. |

Tidak ada endpoint inquiry, media original-filename, list/detail draft version body, atau role-aware static content DTO tambahan selain yang tercantum.

## 7. Envelope, error, dan status HTTP

`ok()` selalu mengirim `200` kecuali route menetapkan status lain, membungkus data sebagai berikut, dan menambahkan `meta.timestamp`. Public locale routes juga memberi `meta.locale` dan `meta.preview`; preview response memakai `Cache-Control: no-store`. Pagination menambahkan `meta.pagination`.

Application error envelope:

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"Data yang dikirim tidak valid.","details":[{"path":"content.hero.imageMediaId","message":"Media tidak ditemukan."}]}}
```

Contoh konflik versi harus mempertahankan `error.details[0].currentVersion`:

```json
{"success":false,"error":{"code":"VERSION_CONFLICT","message":"Konten sudah berubah. Muat ulang data terbaru.","details":[{"path":"baseVersion","message":"Versi tidak cocok.","currentVersion":14}]}}
```

Contoh auth, permission, not-found, media-use, rate-limit, dan preview errors (pesan dapat dilokalkan/berubah, keys/status stabil):

```json
{"success":false,"error":{"code":"UNAUTHORIZED","message":"Access token wajib dikirim.","details":[]}}
```

```json
{"success":false,"error":{"code":"FORBIDDEN","message":"Peran Anda tidak punya izin untuk aksi ini.","details":[]}}
```

```json
{"success":false,"error":{"code":"NOT_FOUND","message":"Data tidak ditemukan.","details":[]}}
```

```json
{"success":false,"error":{"code":"MEDIA_IN_USE","message":"Media masih dipakai dan tidak dapat dihapus.","details":[{"path":"projects (1)","message":"Media masih direferensikan."}]}}
```

Rate-limit response uses HTTP 429 and header `Retry-After` in seconds:

```json
{"success":false,"error":{"code":"TOO_MANY_ATTEMPTS","message":"Terlalu banyak percobaan login. Coba lagi nanti.","details":[]}}
```

```json
{"success":false,"error":{"code":"INVALID_PREVIEW_TOKEN","message":"Token preview tidak valid atau kedaluwarsa.","details":[]}}
```

Kode aplikasi yang dipakai termasuk `INVALID_JSON`, `VALIDATION_ERROR`, `INCOMPLETE_CONTENT`, `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `INVALID_TOKEN`, `INVALID_PREVIEW_TOKEN`, `INVALID_SIGNATURE`, `INVALID_TIMESTAMP`, `INVALID_BODY`, `FORBIDDEN`, `ACCOUNT_DISABLED`, `CANNOT_MODIFY_SELF`, `TOO_MANY_ATTEMPTS`, `NOT_FOUND`, `VERSION_CONFLICT`, `NOTHING_TO_PUBLISH`, `MEDIA_IN_USE`, `CONFLICT`, `LAST_ADMIN`, `EMAIL_EXISTS`, `SLUG_EXISTS`, dan `INTERNAL_ERROR`. Status mengikuti tabel route dan perilaku module; body invalid JSON 400, validasi 422, auth 401/403, duplikat/konflik 409, not found 404, rate-limit 429. Unhandled error menjadi 500 `INTERNAL_ERROR` tanpa detail database.

Route handler yang tidak mengekspor method yang diminta memakai respons framework Next.js. Acceptance runtime menemukan dua contoh `405` dengan body kosong dan tanpa `Content-Type`; ini bukan envelope aplikasi dan perilakunya tidak dinormalisasi oleh backend.

## 8. Authentication contract dan integrasi CMS

- Access JWT berlaku **15 menit**. Token berisi `sub`, `role`, `sid`, `type=access`; setiap request terautentikasi juga memeriksa sesi database, masa sesi, dan status akun. JWT valid secara kriptografis saja tidak cukup.
- Refresh credential opaque berlaku **7 hari**, disimpan sebagai SHA-256 hash, dan sekali pakai. Refresh menciptakan sesi successor dan menghubungkannya melalui `replacedBySessionId`.
- Pemakaian ulang token yang sudah dirotasi dan masih berlaku memberi `401 REFRESH_TOKEN_REUSED` dan mencabut keluarga sesi itu saja. Sesi login independen tetap berlaku. Token tidak dikenal/kedaluwarsa memberi `401 INVALID_REFRESH_TOKEN`.
- Refresh request frontend harus diserialisasi per sesi; jangan mengirim beberapa refresh dengan token lama secara paralel. Replay yang tampak seperti race dapat mencabut keluarga sesi. Setelah 401/403 sesi, hentikan mutasi dan lakukan recovery/login sesuai error; jangan melakukan retry mutasi non-idempotent otomatis.
- Single logout mengharuskan Bearer dan refresh token terkait user. Ia mencabut target beserta penerus. Access+refresh pasangan lama yang sudah dirotasi hanya boleh menyelesaikan logout keluarga itu; pasangan itu tidak dapat mengakses endpoint biasa.
- Logout-all mencabut seluruh sesi. Ganti password mempertahankan sesi saat ini dan mencabut sesi lain. Reset password mencabut semua sesi serta reset token aktif. Perubahan role/status user juga mencabut sesi user; disable menginvalidasi reset credential aktif.
- Email salah dan password salah sama-sama `401 INVALID_CREDENTIALS`. Akun disabled memberi `403 ACCOUNT_DISABLED`; invited belum dapat login/akses protected API.
- Forgot password merespons `202 {accepted:true}` untuk email dikenal maupun tidak dikenal. Reset link berlaku 1 jam, single-use; maksimum 3 token reset per jam per user. Invite berlaku 72 jam dan single-use. Resend mengganti token invite terdahulu untuk akun invited.
- Password baru 12–128 karakter dan tidak boleh sama dengan email pada perubahan/reset/accept invite. Hash baru memakai bcrypt atas prehash SHA-256 ber-domain; hash bcrypt legacy tetap dapat diverifikasi dan tetap memiliki batas historis 72 byte sampai password diganti.
- Login limiter saat ini lima kegagalan per email normalisasi lowercase/trim dalam window 15 menit; request berikutnya menerima 429 dan `Retry-After`. Limiter process-local, bukan per IP, bukan distributed.

Frontend CMS harus merancang penyimpanan credential dengan threat model yang sesuai. Jangan mencatat token ke log, analytics, error report, URL, atau storage sinkron yang dapat dibaca skrip sebagai default. Jangan menyimpan refresh token jangka panjang di `localStorage`. Backend saat ini mengembalikan refresh token dalam JSON dan belum menyediakan cookie refresh HttpOnly/BFF; pilihan cookie/BFF memerlukan desain frontend dan keputusan arsitektur tersendiri. Jangan menyebutnya fitur backend yang sudah ada.

## 9. Static content: field, ownership, dan lifecycle

`PATCH` hanya menerima top-level keys berikut; object bersarang memakai strict schema. Unknown, collection-managed, settings-derived, atau tipe salah menghasilkan 422 dengan path. Semua bagian yang dikirim bersifat patchable; field boleh belum lengkap selama schema/tipe valid.

| Key | Field yang dapat diedit | Catatan |
|---|---|---|
| `homeLabel`, `headerCta` | string | Wajib nonempty untuk publish. |
| `seo` | `title`, `description`, `ogTitle`, `ogDescription`, `ogImageMediaId`, `ogImageUrl`, `ogImageAlt` | `ogTitle`, `ogDescription`, media ID/URL boleh null/absent; title max 60; description dan ogDescription max 160; jika dimensi OG tersedia dan positif, minimum 1200×630. Respons expose `ogImageUrl`, bukan ID sebagai image URL. |
| `hero` | `eyebrow`, `bodyDesktop`, `bodyResponsive`, `workCta`, `contactCta`, `scrollCue`, `imageAlt`, `mediaLabel`, `annotationDesktop`, `annotationTablet`, `annotationMobile`, `captionDesktop`, `captionResponsive`, `imageMediaId`, `imageUrl` | String; media ID/URL boleh null/absent. |
| `introduction` | `label`, `headingFirst`, `headingSecond`, `bodyDesktop`, `bodyTablet`, `bodyMobile`, `capabilities`, `cta`, `annotation`, `captionResponsive`, `imageMediaId`, `imageUrl` | String; media ID/URL boleh null/absent. |
| `services` | `label`, `heading`, `bodyDesktop`, `bodyCompact`, `explore`, `detail.openDetails`, `detail.whatWeDo`, `detail.close` | `items` dikelola collection API dan ditolak. |
| `selectedProjects` | `eyebrow`, `heading`, `viewAll` | `items` dikelola projects. |
| `capabilities` | `eyebrow`, `headingFirstLine`, `headingSecondLine`, `support`, `annotation`, `imageAlt`, `closing`, `stages[] {title,description}`, `imageMediaId`, `imageUrl` | Stages berupa array object; image ID/URL nullable/optional. |
| `whyTerang` | `eyebrow`, `heading`, `columns[] {category,title,description,metadata}` | Array berisi object teks. |
| `clientsTrust` | `eyebrow`, `heading`, `introduction`, `logosLabel`, `note` | `logos` dan `testimonials` collection-managed. |
| `projectGallery` | `eyebrow`, `heading`, `previous`, `next`, `close`, `placeholder` | `items` collection-managed. |
| `contactCtaSection` | `imageCaption`, `eyebrow`, `headingLine1`, `headingLine2`, `description`, `annotation`, `imageMediaId`, `imageUrl` | `ctaUrl` settings-derived dan ditolak pada PATCH. |
| `footer` | `navigationLabel`, `navigation[] {id?,label?}`, `contactTitle`, `socialLabel`, `copyright`, `tagline` | `contact` dan `socialLinks` settings-derived dan ditolak. ID bila diberikan: `work`, `services`, `about`, `contact`. |
| `navigation` | `label`, `menuHeading`, `openMenu`, `closeMenu`, `tagline`, `items[] {id,label}` | String di tiap item. |
| `language` | `label`, `switchTo` | String. |

Semua `imageMediaId` yang diberikan harus merujuk media yang ada. `null`/absent sesuai field yang nullable; URL legacy tetap diterima. Top-level key yang dikirim mengganti keseluruhan key tersebut pada draft; nested partial digabung hanya pada level top-level merge—kirim nested object lengkap yang hendak disimpan agar field nested lama tidak hilang. `baseVersion` wajib positif dan harus cocok. Simpan draft menaikkan versi atomik satu kali; locale disimpan terpisah.

Publish mengulang strict validation, validasi media, dan kelengkapan terhadap default structure locale. Field opsional publish: `seo.ogTitle`, `seo.ogDescription`, `seo.ogImageMediaId`, dan `imageMediaId` pada hero/introduction/capabilities/contact CTA. Field teks wajib harus terisi; koleksi tidak berada dalam snapshot static. Publish menyimpan snapshot JSON immutable, metadata publikasi, serta history dalam satu transaksi. Revalidation berjalan setelah commit. Draft unchanged menghasilkan `409 NOTHING_TO_PUBLISH`; concurrent/stale state dapat `409 VERSION_CONFLICT`.

Discard memulihkan draft dari published dan menaikkan draftVersion; query baseVersion optional. Restore mengambil snapshot historis ke draft, memvalidasi perlindungan referensi media, menaikkan draftVersion, dan **tidak** memublikasikan. Version list memberi metadata, bukan body snapshot. Perubahan per locale independen.

## 10. Collection, settings, dan user request shapes

Semua create mengembalikan 201; GET/PUT/delete/reorder mengembalikan 200. Update koleksi menerima subset field di schema, tetapi jika object `translations` diberikan, seluruh terjemahan `id` dan `en` yang diwajibkan schema harus disertakan. `order` adalah integer nonnegative; bila create tidak menyertakannya, nilai default adalah max order + 10. `isPublished` default true.

| Resource | Create fields dan validasi | Public DTO / visible rules |
|---|---|---|
| Service | `translations.id/en` masing-masing `title`, `descriptionDesktop`, `descriptionCompact` nonempty dan `capabilities` minimal satu string nonempty; optional `order`, `isPublished` | `id,order,title,descriptionDesktop,descriptionCompact,capabilities`; localized; published only. Tidak ada media field. |
| Project | optional slug lowercase alphanumeric/hyphen (jika absent dibuat dari judul id dengan suffix unik); `mediaId` optional/nullable; `translations.id/en` berisi nonempty `title,category,imageAlt`, `annotation` default empty, `description` optional/null; `isFeatured`,`isPublished`,`order` | `id,slug,order,title,category,annotation,imageUrl,imageAlt,isFeatured`; localized; published only. `/content` memakai featured projects jika ada, fallback semua published bila tidak ada yang featured. |
| Gallery item | `mediaId` nonempty wajib; `translations.id/en` nonempty `title,alt`, `description` optional/null; `objectPosition` optional CSS grammar default `50% 50%`; `isPlaceholder`, `isPublished`,`order` | `id,order,imageUrl,alt,title,description|null,objectPosition,isPlaceholder`; localized; published only. |
| Client | `name,mediaId,alt` nonempty; `width` positive int default 120; `order`; `isApproved` default false; `isPublished` default true | `id,name,logoUrl,alt,width,order`; shared/nonlocalized; public hanya approved + published. |
| Testimonial | nonempty `quote,clientName,role,projectName`; `order`; `isApproved` default false; `isPublished` default true | `id,quote,clientName,role,projectName`; shared/nonlocalized; public hanya approved + published. |

Admin list/detail collection DTO memakai record model; Gallery/Client menyertakan relasi media terbatas ke `id,url,width,height,mimeType,folder,size,createdAt`. Project/service/testimonial record memiliki field model dan `translations`/foreign key sesuai tabel. Collection delete admin-only; file media tidak ikut terhapus saat collection dihapus. Client/testimonial: editor yang mengirim `isApproved:true` menerima 403; editor tidak dapat mengubah approval menjadi true. Approval hanya dapat disetel admin. Reorder applies to all five resources; body dan partial-order semantics §3.6. Kirim **seluruh urutan yang diinginkan** pada drag/drop CMS untuk membuat hasil intent pengguna jelas. Races reorder versus create/delete/update belum seluruhnya dites.

Ordering note: admin client/testimonial lists dan combined `GET /content` sort by `order ASC, id ASC`. Standalone `GET /clients-trust` sorts by `order ASC` only, so duplicate order values have no documented stable tie-break there. Reorder normalizes all ranks, but create/update can set equal ranks; use reorder to establish a normalized order.

Hanya Project menerima `mediaId: null` untuk membersihkan referensi. Gallery dan Client membutuhkan media saat create; pada update media boleh tidak dikirim untuk mempertahankan referensi, tetapi `null` bukan nilai yang diterima oleh schema saat ini.

Settings PUT harus mengirim object lengkap:

```json
{"contact":{"email":"editor@example.com","phone":"+62 812 0000 0000","whatsappNumber":"6281200000000"},"socialLinks":[{"platform":"instagram","label":"@terang","url":"https://instagram.com/terang"}],"whatsappCta":{"translations":{"id":{"prefilledText":"Halo, saya ingin berdiskusi."},"en":{"prefilledText":"Hello, I would like to discuss an event."}}}}
```

`whatsappNumber` 8–15 digit; phone nonempty; email valid; platform salah satu instagram/linkedin/youtube/tiktok/facebook/x; social URL HTTPS; dua localized CTA text nonempty. Settings shared kecuali prefilled text locale. PUT admin-only, immediate, no draft/history.

User create `{name,email,role}` membuat status invited dan mengirim email. Jika pengiriman gagal setelah record dibuat, request dapat berakhir 500 sementara record invited tetap ada; periksa list/resend sebelum mengulang create. User PATCH subset `{name?,role?,status?}`; status hanya `active|disabled`; minimal satu field. Self role/status change ditolak. Invite belum diterima tidak dapat dipaksa active lewat PATCH. Minimal satu active admin dijaga dalam concurrent update. Tidak ada DELETE user.

## 11. Reorder, publication side effects, dan visibility

Semua lima endpoint reorder memakai `{orderedIds:["id-a","id-b"]}`. ID duplikat 422; unknown ID 404. ID yang dikirim diletakkan di depan sesuai request; ID lain mempertahankan urutan relatif. Tabel dikunci dan perubahan rank seluruh record dinormalisasi menjadi 10,20,30… dalam transaksi serializable, dengan retry konflik bounded; kegagalan final `409 CONFLICT`. Collection writes juga memicu webhook event setelah data tersimpan.

Visibility: normal public hanya `isPublished:true`; clients/testimonials juga `isApproved:true`. Preview token membuka item unpublished/draft content untuk locale token, tetapi **tidak** melewati syarat approval clients/testimonials. Public `/projects?featured=false` hanya unfeatured projects; omission of `featured` returns both featured and unfeatured published. `/content.selectedProjects` uses featured list or falls back to all published if none featured. Gallery is a separate collection from projects.

Revalidation tags: content publish → `content` and one locale; service → `content,services`; project → `content,projects`; gallery → `content,gallery`; client/testimonial → `content,clients-trust`; settings → `content,settings`; media delete → `content,projects,gallery,clients-trust`. Current frontend does not yet consume tagged backend fetches.

## 12. Query and media limits

| Endpoint | Default | Maximum behavior | Ordering / other query |
|---|---:|---|---|
| `GET /admin/users` | page 1, limit 20 | limit >100 clamps to 100 | `role`, `status`; each single-valued; `createdAt DESC,id ASC`. |
| `GET /admin/media` | page 1, limit 20 | limit >100 rejected 422 | folder enum; search trimmed 1–120 chars across ID, public URL, MIME case-insensitive literal substring; `createdAt DESC,id DESC`. |
| `GET /admin/content/:locale/versions` | limit 20 | >50 clamps to 50 | `publishedAt DESC,version DESC`; positive integer, repeated parameter rejected. |

Page/limit parse as positive safe integers; repeated query keys rejected. Users/media offset must be safe and at most 2,147,483,647 or page validation fails. Empty pages return `data:[]`, `totalPages:0` when total is zero. This endpoint-specific clamp/reject difference is intentional current behavior, not a uniform shared contract.

Upload: `POST /api/v1/admin/media`, `multipart/form-data` fields `file` and `folder`. Missing/non-file `file` or invalid folder returns 422; wrong content type/malformed multipart returns 400 `INVALID_JSON`. Supported folders: `hero`, `introduction`, `capabilities`, `projects`, `gallery`, `clients`, `contact`. Formats: JPEG, PNG, WebP, AVIF, GIF. Actual format is decoded and must match declared MIME. `MEDIA_MAX_BYTES` default 10 MiB; max side 8192 px; max 256 frames; max total frame pixels 33,554,432. Decoder reads pixels; corrupt/unsupported input is 422. Extension/MIME are derived from detected bytes; generated filename UUID. Upload response fields `id,url,width,height,mimeType`; list/detail DTO fields `id,url,mimeType,size,width,height,folder,createdAt`. Original filename is not stored. No `storagePath` in API DTO.

SVG tidak termasuk format upload managed; gunakan salah satu format raster yang didukung untuk logo baru. File SVG di `public/assets/demo-logos/` adalah aset frontend lokal/bundled untuk ilustrasi saat ini, bukan record media CMS dan tidak menjadi contoh format upload. Contoh `logoUrl` di atas menunjukkan bentuk URL DTO; ekstensi PNG tidak menambah field atau menjanjikan URL eksternal tertentu.

Delete requires admin. Project, gallery, client, draft/published/history JSON IDs and managed legacy `/uploads/...` URL references protect media; referenced delete is `409 MEDIA_IN_USE` with `details[].path`. Reference writers and deletion coordinate through database locks; direct SQL may bypass JSON protections. URL `/uploads/:folder/:uuid.ext` is rewritten to a record-gated file handler. Storage deletion follows DB commit and is retried; DB+filesystem are not atomic, crash/orphan reconciliation can require operations. Keep `MEDIA_DIR` on persistent storage in deployed environments; do not place it on an ephemeral container filesystem. Configure `MEDIA_BASE_URL` only to a trusted public origin/prefix.

## 13. Known limitations and follow-up

| Item | Current behavior and impact | Priority / future phase |
|---|---|---|
| Process-local login throttle | Per normalized email, five failures/window; resets across process restart and is not shared across instances. | High production prerequisite before multi-instance public auth; add shared account+trusted-proxy IP limiter in deployment/security phase. |
| Trusted proxy/IP rate limiting | Not implemented; do not trust forwarded headers from arbitrary clients. | High production hardening; configure known proxy chain first. |
| Legacy bcrypt >72-byte behavior | Existing bcrypt hashes remain verifiable with historical truncation until password replacement; new hashes prehash full password. | Medium, user migration/password reset plan. |
| Multi-instance verification | DB-backed row/table locks are implemented; deployment-level multi-process load test not done. | High before horizontal scale. |
| Production mail | `MAIL_WEBHOOK_URL` provider and delivery/retry behavior are not acceptance-tested against provider. | High before invite/reset production use. |
| Docker/Linux seed | Windows runner verified; Linux/container behavior not verified in acceptance. | Medium before choosing that deployment path. |
| Media storage persistence | Local managed directory; deployment requires persistent shared volume/object storage strategy. | High production prerequisite. |
| Filesystem crash recovery | File cleanup is post-commit/retry-based; crash can leave orphan files; reconcile only generated managed names after stopping writes. | Medium operational runbook/monitoring. |
| Out-of-band SQL | Can bypass application JSON reference locks and API protections. | Medium; operationally restrict direct writes. |
| External cache | Backend webhook cannot prove external CDN purge; cache behavior depends on consumer and provider. | High before CDN-backed launch. |
| Unsupported method envelope | Framework 405 may be empty with no Content-Type. | Low; intentional framework behavior; clients should branch on status. |
| Pagination maximums differ | Users clamp; media rejects; history clamps. | Low/product compatibility; preserve per endpoint until versioned contract change. |
| Original media filename | Not persisted or returned. | Low/product decision if CMS needs it; do not expect such field today. |
| Client/trust tie ordering | Admin lists and combined `/content` sort `order ASC,id ASC`; standalone `/clients-trust` sorts by `order ASC` only, so equal ranks have no stable tie-break there. Reorder normalizes ranks. | Low consistency gap; consider aligning query ordering in a later approved implementation phase. |
| Direct LAST_ADMIN error branch | Invariant race verified; explicit error branch not directly reached through supported valid API state due self-change/role protections. | Low additional targeted coverage if safe fixture approach is identified. |
| Reorder cross-operation races | Reorder-vs-reorder tested; create/delete/update race matrix incomplete. | Medium additional concurrency coverage. |
| Combined upload-to-restore workflow | Individual upload, reference, preview, publish, restore and history pieces tested, not one full combined journey. | Medium CMS E2E suite. |
| Phase 00.2 case-level matrix | Only aggregate baseline and F1–F12 plus two tooling findings recoverable. | Low archival gap; do not invent old case outcomes. |
| Landing API integration/preview | Page still uses local dictionary/assets; backend preview only serves API drafts. | Phase 01 implementation prerequisite. |

Contract discrepancy classifications: outdated exact-dictionary claim and old “revalidate route needs creation” wording are documentation-outdated; unsupported methods and endpoint-specific limits are framework/current behavior; missing production controls above are known limitations. No backend source change is authorized in Phase 00.4.

## 14. Product decisions for later phases

The following are pending product decisions only, not approved implementation requirements or existing API fields. Confirm product scope before changing a model or contract:

- Should the Hero H1 (“WE SHAPE THE LIGHT.”) be editable per locale? It is currently a component literal and is absent from the static content schema.
- Should service cards have CMS-managed images? The current service collection and public DTO do not contain a media reference; the landing page uses four local images by index.
- Should the company brand logo/wordmark be CMS-managed? Header currently imports local brand assets and the API has no brand-logo field.
- Does the media picker need original filenames or editable alt-text metadata beyond alt text attached to content/collection records? The Media model does not persist the upload’s original filename.
- What credential storage design will the CMS use? Backend returns access and refresh tokens in JSON and does not set refresh cookies; choosing BFF/HttpOnly cookie storage affects frontend architecture and deployment.
- Should testimonials be rendered on the landing page? Backend public DTO supplies approved testimonials, while the current `ClientsTrust` component only renders illustrative demo logos.
