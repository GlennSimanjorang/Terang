# Review UI Fitur Invoice dan Daftar Perbaikan

Tanggal: 2026-12-16. Cakupan: `components/cms/invoices.tsx`, `invoice-form.tsx`, `invoice-masters.tsx`, `invoice-preview.tsx`, `app/cms/invoice-workspace.css`, `lib/server/invoice-pdf-model.ts`, `lib/server/invoice-pdf.ts`.

> Catatan metode: review dilakukan dengan membaca kode, belum dengan render atau screenshot. Poin B2 berdasarkan hitungan lebar kolom, jadi wajib dicek di browser pada lebar 1366px sebelum dan sesudah perbaikan.

## Yang sudah bagus (pertahankan)

- Form dan pratinjau kertas berdampingan, dengan tab Form/Pratinjau di layar kecil.
- Angka pratinjau memakai modul murni yang sama dengan server dan PDF (`invoice-math.ts`, `invoice-pdf-model.ts`).
- Badge overdue memakai teks dan tanda "!", tidak hanya warna.
- Target sentuh 44px, `tabular-nums`, `aria-pressed` pada zoom, dan komponen `Modal`, `useConfirm`, `MediaField` dipakai ulang.
- Font khusus, judul outline, warna kertas, logo footer, dan baris venue + tanggal acara sudah mengikuti PDF contoh.

## Prioritas 1: bug dan risiko

### B1. Pratinjau invoice terbit bisa berbeda dari PDF
- **File:** `components/cms/invoices.tsx` (`InvoiceDetail`).
- **Masalah:** model pratinjau dibangun dengan `issuedSnapshot: null` dan data master terkini dari tiga fetch terpisah. `admin/issuers` dan `admin/bank-accounts` tidak menyertakan data arsip, dan `admin/customers?limit=100` hanya memuat 100 pelanggan pertama. Hasilnya pratinjau jatuh ke "—", warna fallback, dan tanpa logo, sedangkan PDF memakai snapshot.
- **Perbaikan:** server mengirim model siap-render yang sudah snapshot-aware (mis. field `preview` di `GET /admin/invoices/:id`, dibuat dengan `buildInvoicePdfModel` yang sama dengan route PDF), dan pratinjau detail memakainya. Hapus tiga fetch master dari `InvoiceDetail`. Logo, tanda tangan, dan footer tetap dibaca dari `issuerId` lewat `GET admin/issuers/:id`, yang harus bisa membaca issuer arsip.
- **Verifikasi:** terbitkan invoice, lalu ubah nama pelanggan dan arsipkan issuer serta rekeningnya. Pratinjau di detail harus sama dengan PDF (nama lama, rekening lama, warna lama).

### B2. Baris item form kemungkinan kolaps di lebar 1201 sampai sekitar 1500px
- **File:** `app/cms/invoice-workspace.css` (`.cms-invoice-item`, `.cms-invoice-split`).
- **Masalah:** grid baris item punya kolom tetap sekitar 540px (76 + 92 + 124 + 105 + aksi + gap), sedangkan kolom kiri di layar 1366px hanya sekitar 470 sampai 500px, sehingga kolom deskripsi menyusut hampir ke nol. Breakpoint satu kolom baru di 1200px.
- **Perbaikan:** ubah baris item menjadi dua tingkat. Deskripsi satu baris penuh di atas. Di bawahnya qty, satuan, harga, jumlah, dan aksi. Alternatif: naikkan breakpoint satu kolom ke sekitar 1500px dan jadikan pratinjau tab atau drawer.
- **Verifikasi:** pada lebar 1280, 1366, 1440, dan 1600px, input deskripsi minimal selebar 240px dan tidak ada overflow horizontal.

### B3. Penerbit dan pelanggan pertama dipilih otomatis
- **File:** `components/cms/invoice-form.tsx` (efek pemuatan `issuers` dan `customers`).
- **Masalah:** untuk invoice baru, `issRes.data[0]` dan `custRes.data[0]` dipilih tanpa diminta, sehingga invoice bisa tersimpan ke pelanggan yang salah tanpa disadari. Daftar pelanggan juga dibatasi 100 tanpa pencarian, dan draft yang pelanggannya kemudian diarsipkan menampilkan select kosong tanpa penjelasan. Efek yang sama bergantung pada `issuerId`, `customerId`, `issueDate` sehingga mengambil ulang data setiap tanggal diubah.
- **Perbaikan:** biarkan penerbit dan pelanggan kosong dengan placeholder wajib dipilih (penerbit boleh otomatis hanya bila aktifnya tepat satu). Ganti select pelanggan dengan combobox berpencarian (`admin/customers?q=`). Bila pelanggan draft diarsipkan, tampilkan namanya dengan keterangan "diarsipkan" dan pesan agar memilih ulang. Pisahkan pemuatan master (sekali saat mount) dari logika `dueDate`.
- **Verifikasi:** buka form baru, penerbit dan pelanggan kosong dan tombol simpan menolak sampai dipilih. Buka draft dengan pelanggan yang sudah diarsipkan, pesan jelas muncul.

### B4. `<td style="display:flex">` merusak tabel
- **File:** `components/cms/invoice-masters.tsx` (kolom Aksi tabel pelanggan, penerbit, rekening).
- **Perbaikan:** bungkus tombol di dalam `<div className="cms-row-actions">` dan jangan ubah `display` pada `<td>`. Definisikan `.cms-row-actions` di CSS (flex, gap, wrap).
- **Verifikasi:** garis baris dan tinggi baris sejajar di semua kolom.

### B5. Dialog Terbitkan menampilkan nomor berikutnya dengan elipsis
- **File:** `components/cms/invoices.tsx` (`IssueDialog`).
- **Masalah:** teks "Nomor berikutnya: …/2026/0003" memakai elipsis literal, dan placeholder custom di-hardcode `INV/2026/0003`.
- **Perbaikan:** ambil `numberPrefix` issuer (sertakan di DTO invoice atau fetch `admin/issuers/:id`), tampilkan `INV/2026/0003` utuh, dan pakai nomor itu sebagai placeholder custom.
- **Verifikasi:** issuer berprefiks `INV` dengan counter berikutnya 3 menampilkan `INV/2026/0003` di dialog.

### B6. Status mentah di pratinjau
- **File:** `components/cms/invoice-preview.tsx`.
- **Masalah:** `status.toUpperCase()` memunculkan "ISSUED", "PAID", "VOID" tanpa terjemahan, berbeda dengan `StatusBadge`.
- **Perbaikan:** ekspor label status dari satu tempat (mis. `invoiceStatusLabel(status, t)`) dan pakai di badge maupun meta pratinjau, tanpa `toUpperCase()`.

### B7. Warna fallback tidak konsisten
- **File:** `invoices.tsx`, `invoice-form.tsx`, `invoice-preview.tsx`, `invoice-masters.tsx`.
- **Masalah:** fallback `#e6f000` dan `#faf9f5` berbeda dari default issuer `#C8FF2E` dan `#F3F0E8`.
- **Perbaikan:** satu konstanta `INVOICE_DEFAULT_ACCENT` dan `INVOICE_DEFAULT_PAPER` di modul bersama, dipakai oleh semua file di atas.

## Prioritas 2: desain

### D1. Inline style
- **Masalah:** `style={{ display: "flex", ... }}` tersebar di toolbar, tab submenu (`InvoiceNavTabs`), dan dialog, sehingga hover, fokus, dan responsif tidak seragam.
- **Perbaikan:** pindahkan ke kelas di `invoice-workspace.css` (`.cms-invoice-toolbar`, `.cms-invoice-tabs`, `.cms-dialog-grid`). Tab submenu memakai kelas tab sendiri dengan keadaan `aria-current`, bukan `cms-button` dengan border inline.

### D2. Loading dan empty state
- **Masalah:** loading hanya `<p>Memuat…</p>`, dan `NoResults` dipakai juga saat belum ada invoice sama sekali.
- **Perbaikan:** pakai pola `LoadingStatus` dan skeleton tabel seperti `users.tsx`. Bedakan "tidak ada hasil untuk filter" (`NoResults`) dari "belum ada invoice" (`WorkspaceState` kind `empty` dengan aksi "Buat invoice pertama"). Terapkan juga di daftar pelanggan dan penerbit.

### D3. Hierarki aksi di header detail
- **Masalah:** sampai 6 atau 7 tombol sama bobot (Kembali, Pratinjau, Unduh PDF, Ubah, Review & Terbitkan, Hapus, Batalkan).
- **Perbaikan:** satu aksi utama per status (draft: Review & Terbitkan, terbit: Tandai Lunas). Aksi sekunder (Unduh PDF, Ubah) tetap terlihat. Hapus dan Batalkan pindah ke menu "Lainnya" memakai pola popover di `users.tsx` dengan gaya destruktif. Hilangkan tanda panah dari label "← Kembali" dan pakai ikon.

### D4. Label gaya template
- **Masalah:** `legend` form memakai `uppercase` dan `letter-spacing`, dan meta pratinjau berbentuk `A4 · INV/... · DRAFT`.
- **Perbaikan:** sentence case untuk legend dan meta, sejalan dengan bagian CMS lain. Huruf kapital di dalam kertas invoice dipertahankan karena mengikuti PDF contoh.

### D5. Input rupiah
- **Masalah:** `type="number"` rawan berubah karena scroll-wheel dan tanpa pemisah ribuan.
- **Perbaikan:** input teks `inputMode="numeric"` dengan format `Rp 6.000.000` saat blur dan nilai angka tetap di state. Terapkan pada harga satuan, diskon, dan pajak.

### D6. Input warna issuer
- **Masalah:** warna aksen dan kertas berupa input teks hex tanpa swatch dan tanpa validasi.
- **Perbaikan:** `<input type="color">` berdampingan dengan input hex, dengan validasi `^#[0-9A-Fa-f]{6}$` dan pesan galat per field.

### D7. Tipografi pratinjau berbeda dari PDF
- **Masalah:** pratinjau memakai `var(--font-display)` dan `var(--font-body)` milik CMS, sedangkan PDF memakai TTF di `assets/fonts/invoice`.
- **Perbaikan:** sajikan font yang sama lewat `@font-face` (lewat route atau `public/` yang aman lisensinya) dan pakai di `.cms-invoice-paper`.

### D8. Selisih kecil dari contoh
- Header tabel dan label di contoh berhuruf campuran ("No", "Description", "Bill to"), sedangkan pratinjau memakai huruf kapital.
- Contoh tidak punya baris "DUE" di kanan atas, hanya "NO." dan "DATE.". Putuskan apakah "DUE" dipertahankan.
- Contoh menyembunyikan kolom Qty, Unit, dan Unit Price saat kosong. Pertimbangkan menyembunyikan kolom yang kosong di semua baris.

## Prioritas 3: aksesibilitas

- **A1.** Error per field memakai `cms-field-issue` tanpa `aria-invalid` dan `aria-describedby`, dan fokus tidak pindah ke field yang salah setelah submit. Ikuti pola `users.tsx` (`role="alert"`, id galat, fokus ke field pertama yang bermasalah).
- **A2.** Tombol "Detail" di tiap baris tabel tidak punya konteks. Tambahkan `aria-label` berisi nomor atau nama proyek.
- **A3.** `<div className="cms-sr" aria-live="polite" />` kosong. Hapus, atau isi dengan jumlah hasil ("20 invoice ditampilkan").
- **A4.** Pastikan `.cms-badge[data-status="draft|issued|paid|void"]` punya style di `cms.css` (tidak ditemukan di `invoice-workspace.css`) dan kontras minimal 4.5:1.

## Urutan pengerjaan yang disarankan

1. B1 sampai B3 (menyangkut kebenaran data dan salah pilih pelanggan), disertai uji manual di checklist masing-masing.
2. B4 sampai B7 (cepat, tanpa perubahan API selain B5).
3. D1 dan D2 (satu pass CSS dan skeleton), lalu D3 sampai D6.
4. D7 dan D8 bila ingin pratinjau persis PDF, lalu A1 sampai A4.

## Verifikasi akhir

- `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:regression`.
- Uji manual lebar 375, 768, 1280, 1366, 1600px: form, pratinjau, dialog, tabel pelanggan dan penerbit.
- Bandingkan pratinjau, PDF, dan contoh `INV/2026/0003` berdampingan untuk invoice draft dan invoice terbit yang masternya sudah diubah atau diarsipkan.
