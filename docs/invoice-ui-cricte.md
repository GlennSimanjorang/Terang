# Kritik UI Fitur Invoice Terang

Tanggal: 2026-12-16, diperbarui 2026-12-19 (putaran 4)

**Cakupan:** `components/cms/invoices.tsx`, `invoice-form.tsx`, `invoice-preview.tsx`, `invoice-masters.tsx`, `app/cms/invoice-workspace.css`, `lib/server/invoice-pdf.ts`, `invoice-pdf-model.ts`, `invoice-math.ts`, `invoice-schemas.ts`, migrasi `prisma/migrations/*invoice*`, serta dua PDF: referensi desain (Parataxis, INV/2026/0003) dan hasil render aplikasi (INV/2026/0001).

> **Catatan metode:** sebagian besar temuan berasal dari pembacaan kode. Layout PDF baru sudah dirender di sandbox (dua kasus: invoice lengkap dan invoice lump-sum dengan diskon, pajak, catatan, dua halaman) dan tampil tanpa error. **Pratinjau CMS belum dirender di browser**, `tsc` dan test belum dijalankan di mesin ini, dan route API (`meta.summary`, `?download=1`, serialisasi `Decimal`) serta `useUnsaved` di `core.tsx` belum dibaca.

## Ringkasan status

| Area | Status |
|---|---|
| Alur dan UI CMS (combobox, draf, undo, tanggal lunas/batal, daftar, input) | Sebagian besar beres (lihat bagian "Sudah beres") |
| Kemiripan PDF dengan referensi | Naik dari sekitar 60-70% ke jauh lebih dekat setelah putaran ini |
| Pratinjau vs PDF | Skala dan proporsi kini disamakan (595px = A4 dalam pt) |
| Yang masih terbuka | Mode PPN tersimpan dan tarif per penerbit, slot e-meterai, footer tiap halaman PDF, jarak Qty-Unit |

## Sudah beres

### Putaran 1 dan 2 (UI CMS)

| Poin | Kondisi |
|---|---|
| Combobox pelanggan | Navigasi panah, Enter, Home/End, `aria-activedescendant`, opsi "+ Tambah pelanggan baru", dan opsi aktif ikut ter-scroll |
| Draf hilang tanpa peringatan | Tab disembunyikan di form baru, dialog "Buang perubahan?", `useUnsaved` |
| Hapus bagian/item | Undo hanya mengembalikan yang dihapus (ketikan lain aman), hilang sendiri setelah 15 detik |
| Label "Batal" ambigu | Status "Dibatalkan", dismiss dialog void "Kembali" |
| Tanggal bayar/batal | `paidAt` dan `voidedAt` tampil; tanggal terbit dan jatuh tempo dipisah |
| Daftar | Nomor jadi link, "Belum bernomor", Total rata kanan, ringkasan belum dibayar/lewat tempo, PDF dari baris |
| Tandai Lunas dari daftar | Membuka dialog dengan input tanggal (maksimal hari ini), bukan konfirmasi satu klik |
| Duplikat | Tersedia di semua status, termasuk invoice void |
| Input | Format Rupiah langsung, qty desimal (`DECIMAL(12,2)`), tombol PPN 11% |

### Putaran 3 (kemiripan dengan referensi, 2026-12-19)

| Poin | Perubahan |
|---|---|
| Pratinjau "gepeng" | Kertas kini berlebar 595px dan tinggi minimal 842px (rasio A4). Sebelumnya hanya setinggi isi |
| Skala pratinjau | CSS memakai angka dalam pt seperti PDF, jadi lebar kertas 595px. "100%" = skala 4/3 (A4 fisik 794px). Sebelumnya lebar 794px dengan angka pt, sehingga teks pratinjau sekitar 25% lebih kecil dari PDF |
| Logo header | Batas naik dari 150x42pt ke 230x44pt (pratinjau 140x40px ke 230x44px) |
| Judul `INVOICE /` | 40pt ke 48pt; tidak lagi bergantung lebar jendela (`clamp(..., 4vw, ...)` dihapus) |
| Header kanan | `NO. ...` dan `DATE. ...`, tanpa DUE (jatuh tempo ada di Payment Instruction) |
| Bill to / Project | Label bold hitam 9pt, Title Case |
| Header tabel | Pita lime full-bleed tepi ke tepi, teks Title Case |
| Baris item | Garis pemisah dihapus |
| Kolom | Qty dan Unit tampil hanya jika dipakai; Unit Price hanya jika ada qty (invoice lump-sum cukup satu kolom Amount); jarak Qty-Unit dilonggarkan |
| Blok total | Pita abu-abu full-bleed; blok lime hanya di balik `TOTAL /`; angka total di kanan |
| Format angka | Baris `Rp 6.000.000`, subtotal `Rp17.250.000`, total `IDR17.250.000` (test diperbarui) |
| Payment Instruction | Label dan isi regular, kapital; jeda kecil sebelum `FOR INFO` |
| Tanda tangan | Hanya gambar TTD; garis dan nama dihapus (tidak lagi menggantung saat TTD kosong) |
| Footer | Logo footer di tengah, website kapital di kanan bawah, tanpa garis atas; fallback tagline di tengah |
| Artefak judul outline | Kontur "N" dan "V" pada `display.ttf` saling tumpuk, sehingga muncul segitiga di dalam huruf saat di-stroke. Dibuat ulang `display.ttf` (Syne ExtraBold, overlap dibuang, subset Latin) |

### Putaran 4 (perbaikan daftar terbuka, 2026-12-19)

| Poin | Perubahan |
|---|---|
| PPN 11% basi | Tombol "PPN 11%" kini mengaktifkan mode otomatis (`aria-pressed` + keterangan). Selama aktif, nilai pajak diturunkan langsung dari basis kena pajak sehingga ikut berubah saat item/diskon diedit; mengetik pajak manual membatalkan mode. Belum tersimpan di DB dan tarif masih 11% tetap |
| Header tabel PDF | Header diulang setiap kali baris tabel berpindah ke halaman baru (sebelumnya halaman 2 tanpa header) |
| Tanggal batal mundur | `voidedAt` (timestamp UTC) kini diformat ke tanggal `Asia/Jakarta`, tidak lagi `.slice(0, 10)` |
| Tabel detail tidak rata | Kolom Qty, Harga Satuan, dan Jumlah memakai `cms-col-num` (rata kanan, tabular) |
| Format tanggal campur | Daftar, detail, dan dialog terbit memakai format panjang `16 Des 2026` |
| Tombol "Detail" redundan | Dihapus dari daftar; nomor invoice tetap berupa link |
| "Tanggal Lunas: Lunas …" | Kata "Lunas" diulang dihapus, nilai hanya tanggal |
| Pratinjau sempit | Kolom pratinjau detail minimal 500px; skala "Sesuaikan" tidak turun di bawah 0,8 (scroll horizontal alih-alih teks mengecil) |
| Logo/TTD detail | `invoiceDto` membawa `logoMediaId`, `signatureMediaId`, `footerMediaId`; pratinjau detail tidak lagi fetch issuer terpisah dengan `.catch(() => {})` |
| Font `N`/`V` aneh | `display.ttf` (dua folder) diganti Syne ExtraBold wght 800 dengan overlap dihapus; `N` dan `V` satu kontur bersih tanpa segitiga saat di-stroke |
| Ukuran logo tetap | Issuer punya `logoWidth`/`logoHeight` (default 230×44 pt), dapat diatur di dialog Penerbit (40–340 × 16–120); dipakai di pratinjau, PDF, dan snapshot saat terbit. Migrasi `20261219000000_issuer_logo_size` |
| Ukuran logo per invoice | Logo di pratinjau form punya dua handle panah mungil (9px, border 1px, latar transparan, digeser ke luar tepi logo agar tidak menutupi): ↔ di sisi kanan dan ↕ di sisi bawah, keduanya mengubah ukuran proporsional; keyboard panah 5%. Selector `.cms .inv-doc-logo-wrap .inv-doc-resize-handle` sengaja lebih spesifik dari `.cms button` (min-height 44px/padding) agar tombol tetap mungil. Nilai `logoWidth`/`logoHeight` invoice jadi override (NULL = ikut penerbit). Tersimpan di draf, ikut duplikat/snapshot/PDF. Migrasi `20261219010000_invoice_logo_size` |
| Ukuran footer per invoice | Pola sama dengan logo: gambar footer punya handle ↔/↕ di pratinjau form; ukuran default penerbit `footerWidth`/`footerHeight` (220×34 pt, atur di dialog Penerbit 40–340 × 16–80) dan override invoice `footerWidth`/`footerHeight` (NULL = ikut penerbit). Dipakai di pratinjau, snapshot saat terbit, dan PDF. Migrasi `20261219020000_footer_size` |
| Jarak header invoice responsif | `.cms .cms-invoice-page-head` (0,2,0) mengalahkan `margin:0` dari `.cms .cms-gallery-page-head` sehingga tombol Buat Invoice dan tab tidak menempel di layar sempit (margin bawah 18px) |

## Perbandingan dengan referensi

| Elemen | Referensi | Sekarang |
|---|---|---|
| Palet (kertas, lime, abu) | `#F3F0E8`, `#C8FF2E`, `#EFEFEF` | Sama |
| Urutan blok dan Payment Instruction | Sama | Sama |
| Format angka | Baris spasi, total `IDR` | Sama |
| Header tabel dan blok total | Full-bleed | Sama |
| Footer | Logo tengah, website kanan | Sama |
| Judul | Huruf lebih tinggi relatif ke lebar | Syne ExtraBold lebih melebar: tinggi huruf mendekati, tetapi lebih lebar (sekitar 385pt vs 279pt di referensi). Mungkin perlu font atau bobot lain |
| Margin | Sekitar 20-34pt, tipografi lebih besar | 40pt |
| Unit Price | Hanya satu nominal per baris | Ditampilkan bila ada qty |
| e-meterai | Ada di kiri tanda tangan | Belum ada slot |
| Halaman penuh | Kertas berhenti setelah blok payment | Seluruh halaman A4 berwarna kertas (disengaja) |

## Masih terbuka

### Prioritas 1

1. **PPN 11% belum persisten dan tarif belum dapat diatur.** Mode otomatis kini bertahan selama form terbuka, tetapi belum disimpan di DB (buka ulang draf = pajak statis) dan tarif masih hardcode 11%. Simpan mode persen, jadikan tarif dapat diatur per penerbit, dan pastikan tarif yang berlaku dengan akuntan.
2. **Slot e-meterai.** Referensi menempatkan e-meterai di kiri tanda tangan. Saat ini area itu hanya kosong (tanpa penanda). Pilihan: field media opsional "Meterai", atau minimal area kosong tertandai di pratinjau. Butuh keputusan dan migrasi.

### Prioritas 2

- **Footer PDF hanya di halaman terakhir**; header tabel sudah diulang di halaman 2. Perlu digambar per halaman bila diinginkan.
- **Jarak Qty-Unit** pada tabel pratinjau dan PDF memakai jarak sekitar 14pt; referensi lebih lega (sekitar 30pt) bila diperlukan.

## Verifikasi

### Wajib sebelum dianggap selesai
1. ~~**Ganti `display.ttf`** di dua folder~~ — sudah diganti (2026-12-19): Syne ExtraBold wght 800 dengan overlap dihapus; `N` dan `V` kini satu kontur bersih, tanpa segitiga saat di-stroke.
2. `npx.cmd tsc --noEmit`. Perubahan tipe: `PayDialog` memakai `Pick<InvoiceSummaryDto, ...>`, `UndoEntry` baru, props pratinjau.
3. `node --test scripts/invoice-pdf-model.test.mjs` dan `npm.cmd run test:regression` (assertion format angka sudah disesuaikan: `Rp 375.000`, `Rp17.250.000`, `IDR17.250.000`).
4. Unduh PDF dari invoice terbit dan tempel di samping referensi. Cek khusus: logo wordmark panjang (batas 230pt), gambar footer di tengah, invoice tanpa qty (hanya Amount), invoice dengan diskon dan pajak, dua halaman.
5. Buka pratinjau di 1366px dan 1600px. Pastikan tidak lagi gepeng, teks sebanding dengan PDF, dan tombol "100%" menampilkan kertas lebih besar dari "Sesuaikan".

### Putaran 4
1. `npx.cmd tsc --noEmit` — lulus.
2. `npx.cmd eslint` pada file yang diubah — lulus.
3. `npm.cmd run test:unit:invoice` — 13/13 lulus.
4. `npm.cmd run test:regression` — semua suite lulus (exit 0).
5. Belum diuji di browser: mode PPN otomatis (ubah item/diskon saat aktif, lalu ketik manual), kolom pratinjau detail 1366px, tepi judul dengan font baru, input ukuran logo/footer di dialog Penerbit, tarik handle logo/footer di pratinjau lalu simpan draf dan buka ulang, jarak header invoice di layar sempit, dan PDF dua halaman dengan header berulang.

### Dari putaran sebelumnya
- Migrasi `20261216000000_invoice_quantity_decimal` sudah diterapkan ke database.
- Migrasi `20261219000000_issuer_logo_size` sudah diterapkan ke database.
- Migrasi `20261219010000_invoice_logo_size` sudah diterapkan ke database.
- Migrasi `20261219020000_footer_size` sudah diterapkan ke database.
- API: `meta.summary` dikirim; `?download=1` menghasilkan `Content-Disposition: attachment`; `quantity` dari Prisma `Decimal` dikonversi ke number.
- `useUnsaved`: simpan invoice baru tidak memunculkan prompt "perubahan belum disimpan" saat redirect, dan klik tab Pelanggan/Penerbit saat edit draf tertahan guard.
- Uji manual lebar 375, 768, 1280, 1366, dan 1600px; navigasi keyboard penuh pada combobox dengan daftar panjang.

## Yang sudah bagus (pertahankan)

- Split form dan pratinjau dengan tab Form/Pratinjau di layar kecil.
- Perhitungan memakai modul murni yang sama untuk UI, server, dan PDF (dengan pemeriksaan batas aman).
- Dialog terbit menjelaskan invoice tidak bisa diubah lagi, plus pratinjau nomor berikutnya.
- Badge overdue memakai teks dan tanda "!", bukan hanya warna.
- Target sentuh 44px, `tabular-nums`, dan komponen bersama (`Modal`, `useConfirm`, `MediaField`).
- Dirty-tracking dengan baseline yang menghindari status "kotor" palsu saat data master dimuat.
- Format detail proyek "venue + tanggal" sama dengan referensi.
