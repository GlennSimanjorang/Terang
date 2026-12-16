# UI/UX Review — Terang

**Tanggal:** 14 Desember 2026  
**Cakupan:** Website publik, CMS, dan invoice generator. Audit berbasis source code; tidak ada perubahan UI.

## Ringkasan

Terang sudah punya arah visual yang cukup jelas: website publik memakai latar gelap, aksen lime, dan display type; CMS memakai palet gelap yang lebih redup, kontrol minimum 44 px, fokus terlihat, navigasi adaptif, dan pola loading/error yang matang. Aksesibilitas dasar di beberapa area sudah dipikirkan.

Invoice generator **sudah layak sebagai alur operasional dasar**, dengan draf, pilihan penerbit/rekening/pelanggan, rincian bertingkat, total, status, dan unduh PDF. Namun pengalaman membuat dan memeriksa invoice belum terasa aman/nyaman di ponsel dan belum menyediakan pemeriksaan PDF sebelum penerbitan. Rekomendasi: benahi responsivitas form dan tambahkan langkah review/preview sebelum tombol terbitkan.

## Sistem desain yang teramati

- Website publik: latar `#11140f`, teks `#f3f0dc`, muted `#b5b7a7`, aksen `#c5f45a`, fokus `#d7ff72` di [app/globals.css](../app/globals.css:13).
- CMS: ink `#f4f2ed`, muted `#a3a3a3`, base `#111`, panel `#1c1c1c`, aksen `#e6f000`, radius 6 px, padding shell 32 px di [app/cms/cms.css](../app/cms/cms.css:1).
- Kontrol CMS menerapkan ukuran minimum 44 px dan outline fokus, sehingga fondasi target sentuh dan keyboard cukup konsisten: [app/cms/cms.css](../app/cms/cms.css:3).
- Komponen umum sudah mencakup state proses, feedback, dialog, dan tombol aksi tertunda. Sebagian modul CMS baru mengatur layout dengan inline style, sehingga aturan responsif dan konsistensi lebih sulit dipelihara.

## Temuan prioritas tinggi

### 1. Baris item invoice berpotensi meluber di layar kecil

**Lokasi:** [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:387) dan [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:447)  
**Dampak:** Baris item memaksa kolom `2fr 80px 90px 130px 120px auto`; gabungan lebar minimum dan jarak jauh lebih besar daripada viewport ponsel. Ringkasan biaya juga menetapkan kolom 280 px di samping kolom catatan. Ini berisiko membuat form menyempit/overflow dan tombol hapus atau jumlah sulit dijangkau.  
**Aksesibilitas:** WCAG 2.2 AA 1.4.10 Reflow.  
**Saran:** Pada layar sempit, ubah setiap item menjadi susunan kartu/stack dengan label yang tetap terlihat, dan letakkan ringkasan biaya di bawah catatan. Hindari scroll horizontal untuk mengisi form.

### 2. Penerbitan invoice belum punya langkah review yang jelas

**Lokasi:** [components/cms/invoices.tsx](../components/cms/invoices.tsx:252) dan [components/cms/invoices.tsx](../components/cms/invoices.tsx:255)  
**Dampak:** PDF dapat diunduh dari detail, sedangkan draf diterbitkan melalui aksi terpisah. Dalam potongan alur yang ditinjau, tidak terlihat preview PDF/aksi review sebelum menerbitkan; pengguna berisiko menemukan kesalahan format atau data setelah invoice berstatus terbit.  
**Aksesibilitas:** Tidak ada kegagalan WCAG yang dapat dipastikan dari kode ini; ini temuan desain alur dan pencegahan kesalahan.  
**Saran:** Tambahkan langkah review yang merangkum penerbit, pelanggan, nomor/tanggal, rekening, rincian, diskon/pajak, dan total; sediakan preview PDF sebelum aksi terbitkan. Tegaskan bahwa perubahan setelah terbit perlu mengikuti proses koreksi/pembatalan.

## Temuan prioritas sedang

### 3. Layout invoice memakai inline style dengan ukuran desktop tetap

**Lokasi:** [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:363), [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:387), [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:447)  
**Dampak:** Pengaturan layout berada tersebar di JSX; breakpoint dan aturan komponen sulit dibaca bersama. Risiko terlihat langsung pada susunan item dan ringkasan.  
**Saran:** Pindahkan hanya layout form invoice ke kelas CSS bernama dengan breakpoint mobile. Belum perlu membuat design system atau abstraksi baru.

### 4. Status invoice mengandalkan teks, tetapi penanda overdue berpotensi kurang menonjol

**Lokasi:** [components/cms/invoices.tsx](../components/cms/invoices.tsx:24)  
**Dampak:** Status dan overdue ditampilkan sebagai badge teks (ini baik karena tidak mengandalkan warna saja), tetapi keduanya berada dalam `<span>` tanpa hubungan semantik/label untuk dibaca sebagai satu kelompok. Pastikan status overdue mudah dikenali pada daftar padat dan tidak hanya lewat warna merah.  
**Aksesibilitas:** WCAG 2.2 A 1.3.1 Info and Relationships — peluang perbaikan semantik, belum dipastikan sebagai kegagalan pembaca layar tanpa pemeriksaan runtime.  
**Saran:** Beri nama status overdue yang utuh dan gabungkan secara semantik dengan status invoice; cek pembacaan screen reader dan kontras badge pada tema aktual.

### 5. Gaya inline dan token berbeda antara website publik dan CMS

**Lokasi:** [app/globals.css](../app/globals.css:13), [app/cms/cms.css](../app/cms/cms.css:1)  
**Dampak:** Perbedaan visual antara situs publik dan CMS bisa memang disengaja, tetapi nilai aksen berbeda (`#c5f45a` dan `#e6f000`) dan pola typography/spacing tersebar. Perlu acuan untuk mencegah drift antarlayar CMS, bukan menyatukan dua produk visual secara paksa.  
**Saran:** Dokumentasikan token khusus CMS dan gunakan token yang sama antar modul CMS; pertahankan sistem publik terpisah jika memang tujuan brand-nya berbeda.

## Hal yang sudah berjalan baik

- Navigasi CMS punya label, status aktif, dan shortcut skip; menu ponsel situs memakai dialog native, fokus awal, serta penutupan Escape: [components/navigation/MobileMenu.tsx](../components/navigation/MobileMenu.tsx:22).
- Komponen umum CMS mendukung status sukses/error, tombol proses, dan dialog konfirmasi; layak dipakai konsisten lintas modul.
- Form invoice memakai label terhubung secara implisit, validasi field, penanda nama aksesibel untuk kontrol item, dan total yang dihitung langsung: [components/cms/invoice-form.tsx](../components/cms/invoice-form.tsx:283).
- Website publik punya CTA utama/sekunder dan struktur bagian yang mudah dikenali; pertahankan hierarki ini sambil mengecek pada viewport nyata.

## Rekomendasi UI/UX untuk Terang

1. **Prioritas pertama — invoice di ponsel:** susun line item dan ringkasan dalam layout bertumpuk; pastikan seluruh kontrol dapat digunakan tanpa scroll horizontal.
2. **Prioritas kedua — review sebelum terbit:** tampilkan ringkasan invoice dan preview PDF sebelum status berubah ke issued.
3. **Rapikan konsistensi CMS:** pindahkan aturan layout inline yang berpengaruh ke breakpoint menjadi CSS per komponen; samakan tinggi/padding kontrol dan badge.
4. **Uji kontras aktual:** terutama teks muted, badge status, placeholder, dan aksen pada panel gelap. Source saja tidak cukup untuk memastikan rasio kontras setiap pasangan warna.
5. **Validasi di viewport 320–375 px dan keyboard:** uji invoice, tabel, dialog, menu ponsel, serta urutan fokus; cek zoom 200% dan reduced motion.
6. **Jaga website publik tetap ekspresif:** pertahankan warna dan tipografi khas, tetapi pastikan CTA, informasi layanan, bukti proyek, dan kontak tetap mudah ditemukan pada mobile.

## Ringkasan status

- **Invoice generator:** fungsional dan cukup lengkap untuk membuat, mengelola, serta mengunduh invoice; belum ideal untuk alur mobile dan review sebelum terbit.
- **Temuan UI responsif utama:** 1 temuan tinggi (layout form invoice tetap).
- **Temuan desain alur:** 1 temuan tinggi (review/preview sebelum penerbitan).
- **Audit aksesibilitas:** pemeriksaan source saja; rasio kontras, screen reader, dan perilaku browser belum diverifikasi langsung.

## Rencana tindak lanjut

**P0:** responsivitas form invoice; langkah review sebelum penerbitan.  
**P1:** ukur kontras tema CMS dan uji keyboard/screen reader untuk alur invoice.  
**P2:** rapikan layout inline serta dokumentasikan token desain CMS.
