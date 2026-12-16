# Kritik UI Fitur Invoice Terang

Tanggal: 2026-12-16

**Cakupan:** `components/cms/invoices.tsx`, `invoice-form.tsx`, `invoice-preview.tsx`, `invoice-masters.tsx`, `app/cms/invoice-workspace.css`, dan `docs/invoice-ui-review.md`.

> **Catatan metode:** review ini berdasarkan pembacaan kode. Belum ada render atau screenshot, dan generator PDF serta API belum dibaca. Poin yang menyangkut tampilan visual wajib dicek di browser (mis. lebar 1366px).

## Verdict

Fungsinya solid dan di atas rata-rata CMS internal. Alur draf → review → terbit → lunas/void jelas, state loading/empty/error tersedia, dan aksesibilitas diperhatikan. Sebagian besar poin di `docs/invoice-ui-review.md` sudah terlihat ter-implement di kode. Masih ada beberapa gap yang akan terasa saat dipakai harian.

## Prioritas 1: perbaiki dulu (severity 3)

### 1. Combobox pelanggan susah dipakai dengan keyboard
- **Prinsip:** H4 Consistency and standards, aksesibilitas keyboard.
- **Masalah:** `onBlur` pada input menutup list setelah 120ms, sehingga saat user menekan Tab ke opsi, list sudah hilang. Tidak ada navigasi panah.
- **Perbaikan:** tambahkan navigasi panah atas/bawah, Enter untuk memilih, dan `aria-activedescendant`. Opsi tidak perlu berupa tombol yang bisa difokus.

### 2. Pelanggan tidak ditemukan menjadi jalan buntu
- **Prinsip:** H9 Error recovery, error dead ends.
- **Masalah:** hanya muncul "Pelanggan tidak ditemukan." tanpa langkah berikutnya.
- **Perbaikan:** tambahkan opsi "+ Tambah pelanggan baru" yang membuka `CustomerDialog` langsung dari form.

### 3. Draf bisa hilang tanpa peringatan
- **Prinsip:** H3 User control and freedom, H5 Error prevention.
- **Masalah:** tab Pelanggan dan Penerbit tetap tampil saat form dibuka, sehingga satu klik menghapus seluruh isian. "Hapus Bagian" dan tombol × item juga langsung menghapus tanpa undo.
- **Perbaikan:** sembunyikan tab saat mengedit, atau beri guard "ada perubahan belum disimpan". Beri konfirmasi atau undo untuk hapus bagian dan item.

### 4. Label "Batal" ambigu
- **Prinsip:** H4 Consistency, H2 Match real world.
- **Masalah:** status void berlabel "Batal", dan di `VoidDialog` tombol dismiss juga "Batal", bersebelahan dengan "Batalkan Invoice". Mudah salah klik.
- **Perbaikan:** ubah label status menjadi "Dibatalkan" dan tombol dismiss menjadi "Kembali".

### 5. Tanggal bayar dan tanggal batal tidak tampil
- **Prinsip:** H1 Visibility of system status.
- **Masalah:** DTO sudah memiliki `paidAt`, `issuedAt`, dan `voidedAt`, tetapi halaman detail hanya menampilkan tanggal terbit dan jatuh tempo.
- **Perbaikan:** tampilkan "Lunas 12 Des 2026" untuk invoice lunas, dan tanggal pembatalan di samping alasan void.

## Prioritas 2: peningkatan UI (severity 2)

### Pratinjau
- **Belum benar-benar WYSIWYG.** Mode "Sesuaikan" membuat kertas reflow mengikuti lebar kontainer (font 8,5–9,5px), bukan di-scale. Line break bisa berbeda dari PDF, dan di lebar ≤560px layout kertas berubah jadi kolom.
  - **Perbaikan:** render kertas berlebar tetap (sekitar 794px untuk A4) lalu skala dengan `transform: scale()`.
- **Tombol "100%" bukan 100%.** Lebarnya 680px, bukan A4. Sesuaikan lebar atau ganti labelnya.

### Halaman detail
- **Informasi ganda.** Tabel di kiri dan kertas di kanan menampilkan isi yang sama (H8 Minimalist design). Jadikan kertas sebagai tampilan utama, atau buat pratinjau tertutup secara default di bawah 1200px.
- **Hierarki aksi.** Tombol "Sembunyikan Pratinjau" setara bobotnya dengan aksi dokumen. Pindahkan ke header pratinjau.
- **Meta tanggal.** "Tanggal Terbit / Jatuh Tempo" digabung dengan tanda "—" sehingga terbaca seperti rentang. Pisahkan menjadi dua field agar jatuh tempo bisa disorot saat overdue.

### Daftar invoice
- Jadikan nomor invoice sebagai link ke detail. Saat ini hanya ada tombol "Detail" kecil di kolom paling kanan.
- Kolom Nomor dan Status sama-sama menampilkan "Draf". Ganti kolom nomor menjadi "Belum bernomor".
- Rata kanan kolom Total dengan `tabular-nums` (cek gaya `cms-table`).
- Tandai overdue dengan menyorot tanggal jatuh tempo berwarna merah, bukan badge kedua di setiap baris.

### Input
- **`RupiahInput`** menampilkan digit mentah saat fokus (`6000000`), pemisah titik baru muncul setelah blur. Format secara langsung saat mengetik.
- **Qty** hanya menerima bilangan bulat. EO sering menagih 0,5 atau 1,5 hari. Pertimbangkan mengizinkan desimal.
- **Pajak** hanya bisa diisi nominal Rp manual, sehingga user menghitung PPN sendiri (Tesler's Law). Tambahkan toggle PPN atau input persen.
- **Placeholder qty "1"** menyiratkan nilai default, padahal kosong berarti tanpa qty. Ubah placeholder atau beri keterangan.

### Mobile
- Tombol ↑ ↓ × per item berarti tiga target 44px per baris dan terasa berat. Pertimbangkan drag handle atau pindah ke menu ⋯.

## Prioritas 3: gap workflow (nice to have)

- Aksi "Duplikat sebagai draf" (invoice EO sering berulang: DP, termin, pelunasan).
- Ringkasan di atas daftar, mis. "Belum dibayar Rp X · Lewat tempo Rp Y".
- "Tandai Lunas" dan "Unduh PDF" langsung dari baris daftar.
- Pastikan "Unduh PDF" benar-benar mengunduh, bukan hanya membuka tab baru (cek header `Content-Disposition`).

## Yang sudah bagus (pertahankan)

- Split form dan pratinjau, dengan tab Form/Pratinjau di layar kecil.
- Perhitungan angka memakai modul murni yang sama dengan server dan PDF.
- Dialog terbit menjelaskan bahwa invoice tidak bisa diubah lagi, plus pratinjau nomor berikutnya.
- Badge overdue memakai teks dan tanda "!", tidak hanya warna.
- Target sentuh 44px, `tabular-nums`, `aria-pressed` pada zoom, dan komponen `Modal`, `useConfirm`, `MediaField` dipakai ulang.

## Urutan pengerjaan yang disarankan

1. Prioritas 1 nomor 1–5.
2. Pratinjau skala tetap dan penyederhanaan halaman detail.
3. Perbaikan daftar dan input (format Rupiah langsung, PPN, qty desimal).
4. Gap workflow.

## Verifikasi

- Uji manual di lebar 375, 768, 1280, 1366, dan 1600px: form, pratinjau, dialog, tabel.
- Uji navigasi keyboard penuh pada combobox pelanggan.
- Bandingkan pratinjau dan PDF berdampingan untuk draf dan invoice terbit.
- `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:regression`.