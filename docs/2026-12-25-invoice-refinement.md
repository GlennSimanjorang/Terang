# TERANG: Invoice Management Refinement (v2)

## 1. Background

Client butuh pembuatan invoice dengan workflow sederhana. Implementasi existing sudah punya fondasi yang baik, tetapi beberapa fiturnya lebih fleksibel dari kebutuhan client.

Refinement ini menyederhanakan workflow dan scope dengan memakai ulang implementasi existing sebanyak mungkin. Revisi v2 menyesuaikan template TERANG dengan invoice asli (contoh: INVOICE-HEPIKA-GBK.pdf) dan menghapus fitur PPN.

Rencana implementasi awal ada di `2026-12-14-invoice.md`. Jika berbeda, scope di dokumen ini yang dipakai.

## 2. Main Workflow

1. Masuk ke halaman Invoice.
2. Klik Buat Invoice.
3. Pilih template TERANG atau PARATAXIS.
4. Isi data pelanggan, informasi acara, dan item tagihan.
5. Isi spesifikasi alat (template TERANG).
6. Preview invoice.
7. Simpan dan download PDF.

Identitas penerbit, rekening, tanda tangan, syarat dan ketentuan, serta desain mengikuti template yang dipilih.

## 3. Functional Requirements

### 3.1 Invoice Template

Hanya ada dua template tetap, TERANG dan PARATAXIS. Masing-masing punya desain PDF, identitas penerbit, rekening, dan penomoran sendiri. User tidak bisa menambah, menghapus, atau mengarsipkan penerbit.

### 3.2 Struktur PDF TERANG

Logo TERANG tampil di setiap halaman. Footer berisi tanggal invoice dan nomor halaman.

**Halaman 1: Invoice**

- Judul INVOICE, Ref, Date, Tgl Jatuh Tempo.
- From (penerbit) dan To (pelanggan).
- Blok acara: nama acara, lokasi, tanggal acara.
- Tabel: Item, Qty + satuan, Freq + satuan, Unit Price, Total.
- Instruksi pembayaran dan rekening.
- Kontak untuk pertanyaan invoice.
- Kota, tanggal, tanda tangan, dan nama penanda tangan.

**Halaman 2: Specification**

- Tabel alat dikelompokkan per kategori, misalnya Lighting, Rigging, Sound System.
- Kolom: nama alat, qty, satuan, freq, satuan freq.
- Penutup "THANK YOU FOR YOUR BUSINESS!".

**Halaman 3: Syarat dan Ketentuan**

- Teks tetap sesuai invoice asli (10 poin).

Jika item atau spesifikasi tidak muat, tabel lanjut ke halaman berikutnya dengan header tabel diulang.

### 3.3 Create Invoice (TERANG)

Pertahankan form dan live preview existing.

| Bagian | Input user |
|---|---|
| Invoice | Nomor (opsional diubah), tanggal, jatuh tempo |
| Pelanggan | Nama perusahaan, nama PIC, alamat, nomor telepon |
| Acara | Nama acara, lokasi, tanggal acara |
| Item tagihan | Deskripsi (bisa multi-baris), qty, satuan, freq, satuan freq, unit price |
| Spesifikasi | Kategori, nama alat, qty, satuan, freq, satuan freq |

Terisi otomatis: identitas penerbit, logo dan desain, rekening, kontak invoice, tanda tangan, syarat dan ketentuan, nomor default, serta total per item.

Perhitungan: **Total item = Qty × Freq × Unit Price**.

Spesifikasi hanya daftar alat dan tidak memengaruhi nominal tagihan.

### 3.4 PPN

Fitur PPN dihapus:

- Tidak ada input, toggle, atau persentase PPN di form dan Pengaturan.
- Tidak ada perhitungan PPN atau baris PPN di preview dan PDF.
- Nominal tagihan dihitung tanpa pajak.

Poin 2 pada Syarat dan Ketentuan (harga belum termasuk PPN) tetap dicetak sebagai teks, mengikuti invoice asli.

### 3.5 Customer Information

Data pelanggan diketik manual di setiap invoice dan disimpan sebagai bagian dari invoice. Tidak ada database, halaman, pencarian, CRUD, atau arsip pelanggan.

### 3.6 Invoice History

- Daftar invoice dengan pagination.
- Search berdasarkan nomor invoice atau nama pelanggan.
- Filter berdasarkan template.
- Preview, edit, delete, dan download ulang PDF.

Invoice tidak punya status (draft, issued, paid, void) dan tidak ada langkah issue, lunas, atau void. Begitu disimpan, invoice bisa diedit, dihapus, dan di-download. Edit invoice tetap memakai snapshot penerbit dan rekening saat invoice dibuat.

Tidak ada payment tracking atau ringkasan outstanding dan overdue. Tanggal jatuh tempo hanya dicetak di invoice.

### 3.7 Invoice Numbering

Hybrid Numbering:

- Nomor dibuat otomatis, diberikan saat invoice disimpan, dan bisa diubah manual sebelum disimpan.
- Edit invoice tidak mengganti nomornya.
- TERANG dan PARATAXIS punya sequence masing-masing.
- Nomor unik dalam penerbit yang sama.
- Nomor yang sudah dipakai tidak digunakan ulang secara otomatis, termasuk nomor invoice yang sudah dihapus.
- Contoh TERANG: `Inv[112]`.

### 3.8 Invoice Settings

Menggantikan halaman dynamic issuer management, dengan dua konfigurasi tetap (TERANG dan PARATAXIS).

- Penerbit: nama usaha, nama pemilik, alamat, email, telepon.
- Pembayaran: nama bank, nomor rekening, nama pemilik rekening.
- Kontak invoice: nama kontak, telepon, email.
- Tanda tangan: nama penanda tangan, kota.
- Penomoran: prefiks dan konfigurasi nomor.

Tidak bisa diubah: desain, layout, logo, warna, gambar tanda tangan, teks syarat dan ketentuan, jumlah penerbit.

Perubahan pengaturan hanya berlaku untuk invoice baru. Invoice lama menyimpan snapshot data saat dibuat.

### 3.9 PDF Generation

- PDF mengikuti desain asli template.
- Live preview konsisten dengan PDF, termasuk jumlah halaman.
- Perhitungan nominal akurat.
- Invoice bisa di-download ulang dari History.

### 3.10 Responsive Design

Desktop mempertahankan form dan live preview. Mobile memakai layout yang mudah diisi, termasuk input item dan spesifikasi. Komponen mengikuti design system CMS existing.

### 3.11 Authorization

Hanya role Admin, memakai authentication dan authorization CMS existing.

### 3.12 Spesifikasi Desain PDF TERANG

Acuan: `C:\Users\USER\Documents\Bekom\INVOICE-HEPIKA-GBK.pdf`. Ukuran dalam pt, koordinat dari kiri atas.

**Halaman dan warna**

- A4 (595 × 842), latar putih.
- Aksen biru `#0070C0`: judul, header tabel, blok acara, nomor halaman.
- Teks hitam `#000000`, tanggal footer abu `#7F7F7F`, link email biru `#0000FF`.

**Font**

| Dipakai di | Font | Ukuran |
|---|---|---|
| Judul halaman | Akira Expanded SuperBold | 11-16 |
| Penutup halaman 2 | Akira Expanded SuperBold | 10,6 |
| From, label utama | Creato Display Bold | 12 |
| To, blok acara | Creato Display Medium/Bold/ExtraBold/BoldItalic | 10,4-11 |
| Ref, pembayaran, syarat | Creato Display Regular/Bold/Italic | 10,1 |
| Header tabel | Creato Display Bold, Metropolis Bold | 11 (sub-label 7), putih |
| Isi tabel | Metropolis, Arial Bold untuk angka | 10-11 |
| Nomor halaman, footer | Arial | 10-20 |

**Layout semua halaman**

- Logo: x 54, y 36, ukuran 185 × 18.
- Judul rata kanan di sekitar x 563.
- Garis footer hitam: x 56, y 789, lebar 485, tebal 1.
- Elemen gambar footer: x 54, y 798, ukuran 485 × 16. Tanggal dan nomor halaman di kanan bawah.

**Halaman 1**

- From mulai x 55, To mulai x 305, keduanya di sekitar y 155.
- Blok acara: biru, tebal, miring dan bergaris bawah untuk nama dan lokasi.
- Header tabel: blok biru x 29 sampai 566, y 402, tinggi 28. Urutan kolom: Item, Qty, Freq, Unit Price, Total, teks rata tengah.
- Pembayaran di kiri bawah, tanggal dan tanda tangan di kanan bawah. Gambar tanda tangan x 438, y 583, ukuran 115 × 80.

**Halaman 2**

- Tabel spesifikasi x 107, y 108, lebar 394, border hitam, kategori di kolom kiri. Di PDF asli tabel ini berupa gambar, jadi di sistem harus digambar ulang dari data.

**Aset yang perlu disiapkan**

- Logo, gambar footer, dan tanda tangan (PNG).
- File font asli beserta pengecekan lisensinya. Jika tidak tersedia, pakai pengganti yang mirip.

## 4. Navigation Structure

- **Daftar Invoice:** history, search, filter, buat, preview, edit, delete, download.
- **Pengaturan:** konfigurasi TERANG dan PARATAXIS.

Tab Pelanggan dan Penerbit dihapus.

## 5. Existing Feature Comparison

| Existing Feature | Refinement |
|---|---|
| Dynamic issuer management | TERANG dan PARATAXIS tetap |
| Add/edit/archive issuer | Edit pengaturan saja |
| Dynamic issuer color | Desain template tetap |
| Multiple bank accounts | Satu rekening per template |
| Bank account selector | Otomatis |
| Customer database dan CRUD | Input manual |
| PPN / `taxAmount` | Dihapus |
| Status draft/issued/paid/void/overdue | Dihapus |
| Issue, pay, void | Diganti Simpan, Edit, Delete |
| Invoice History, Live Preview | Dipertahankan |
| PDF Generation | Disesuaikan dengan invoice asli |
| Invoice Numbering | Hybrid Numbering |
| Spesifikasi alat | Bagian dari PDF TERANG (cek dukungan existing) |

## 6. Technical Approach

Audit implementasi existing sebelum menentukan bagian yang dipakai ulang, disederhanakan, atau dihapus. Database multi-issuer boleh dipertahankan selama user hanya melihat dua penerbit.

Perhatikan:

- Keamanan data existing dan migrasi. Tidak ada destructive migration sebelum dependensi dan data diperiksa.
- `taxAmount`: hentikan pemakaiannya di input, perhitungan, dan PDF dulu, jangan langsung drop kolom.
- Snapshot invoice dan penerbit, sekarang diambil saat invoice pertama kali disimpan.
- Status: hapus transisi status dan pembatasan edit/delete khusus draft di API dan UI. Kolom status existing jangan langsung di-drop.
- Validasi server-side, keunikan nomor, dan akurasi perhitungan.
- Penyimpanan item spesifikasi per invoice, berikut urutan dan kategorinya.
- Authorization CMS dan komponen yang bisa dipakai ulang.

## 7. Pending Decisions

- Data existing berstatus draft atau void: ikut tampil sebagai invoice biasa, disembunyikan, atau dihapus. Draft belum punya nomor, dan invoice void bisa terlihat seperti tagihan yang berlaku.
- Format nomor: rencana awal `{prefix}/{tahun}/{urut 4 digit}`, sedangkan invoice TERANG memakai `Inv[112]`.
- Invoice lama yang sudah memakai PPN: total tetap seperti semula (disarankan) atau dihitung ulang.
- Jatuh tempo: contoh invoice 17/08/2026, setelah acara 26/07/2026, sedangkan syarat poin 3 mewajibkan pelunasan sebelum acara.
- Grand Total: invoice asli hanya punya total per baris. Perlu baris Grand Total jika item lebih dari satu?
- Kurung siku pada Ref dan tanggal: ikut dicetak atau hanya placeholder.
- Kolom satuan freq di halaman spesifikasi: sebagian tertulis "1", bukan "Day".
- Tanda tangan: cukup aset tetap, atau bisa diunggah ulang.
- Koreksi teks asli: "Tanggerang" menjadi "Tangerang", "pihak ain" menjadi "pihak lain".
- Save & Download behavior, detail mobile layout, strategi migrasi data.

## 8. Acceptance Criteria

- User bisa memilih TERANG atau PARATAXIS, dengan penerbit dan rekening terisi otomatis.
- User bisa mengisi pelanggan, acara, item, dan spesifikasi secara manual.
- Total item sama dengan Qty × Freq × Unit Price.
- Tidak ada input atau perhitungan PPN.
- Tidak ada status invoice; semua invoice tersimpan bisa diedit dan dihapus.
- PDF TERANG berisi Invoice, Specification, dan Syarat dan Ketentuan sesuai desain asli.
- Live preview sama dengan PDF.
- Invoice tersimpan, bisa diedit, dihapus, dan di-download ulang.
- Perubahan pengaturan tidak mengubah invoice lama.
- Nyaman dipakai di desktop dan smartphone.
