# KEBAB SIMPANG — Multi-Page Web App & Admin Panel

Website pemesanan online **multi-halaman (multi-page)** dan Dashboard Admin untuk **KEBAB SIMPANG**, dirancang presisi mengikuti mockup UI/UX dengan sistem pembayaran QRIS kode unik, keranjang persisten, pelacakan real-time, dan arsitektur database siap cloud (**Vercel Postgres / Neon** di cloud & **SQLite** di lokal).

---

## Daftar Halaman (12 Halaman Terpisah)

### Halaman Pelanggan (Tidak Wajib Login untuk Memesan)
1. `/` (`public/index.html`) — **Beranda**: Hero banner, keunggulan layanan, filter Menu Favorit, modal kustomisasi kepedasan & topping, dan Keranjang Kamu.
2. `/menu` (`public/menu.html`) — **Katalog Menu Lengkap**: Pencarian menu, pengurutan harga, filter kategori dinamis, dan keranjang belanja.
3. `/cara-pesan` (`public/cara-pesan.html`) — **Cara Pesan, FAQ & Kontak Counter**: Panduan 4 langkah pemesanan, jam operasional, alamat, dan tombol chat WhatsApp counter.
4. `/lacak` (`public/lacak.html`) — **Lacak & Riwayat Pesanan**: Lacak pesanan menggunakan Nomor Pesanan (`KS-0142`) atau Nomor WhatsApp, serta riwayat otomatis jika login.
5. `/checkout` (`public/checkout.html`) — **Checkout**: Form Data Pemesan (tanpa wajib bikin akun) dan ringkasan belanja.
6. `/pembayaran` (`public/pembayaran.html`) — **Pembayaran QRIS**: Kode QRIS, hitung mundur 30 menit persisten, nominal kode unik 3 digit, dan upload foto bukti bayar terkompresi.
7. `/status` (`public/status.html`) — **Status Pesanan Real-time**: Stepper 4 tahap yang otomatis diperbarui saat Admin memproses pesanan.
8. `/login` (`public/login.html`) — **Login & Daftar Satu Pintu**: Otomatis mengarahkan ke Dashboard Admin jika login menggunakan akun Admin, atau ke akun Pembeli, lengkap dengan tombol **Lanjutkan dengan Google**.

### Halaman Admin (Terproteksi Token — Wajib Login Admin)
9. `/admin` (`public/admin/index.html`) — **Pesanan Masuk**: Statistik KPI real-time, filter status, pencarian pesanan, catatan pembeli, modal verifikasi bukti transfer, dan tombol proses pesanan.
10. `/admin/menu` (`public/admin/menu.html`) — **Kelola Menu & Topping**: Tambah/edit/hapus menu beserta foto, toggle stok Tersedia/Habis, CRUD topping tambahan, dan pengaturan default kepedasan.
11. `/admin/laporan` (`public/admin/laporan.html`) — **Laporan Penjualan**: Ringkasan omzet bersih, grafik menu terlaris, rekap status, ekspor CSV, dan cetak laporan.
12. `/admin/pengaturan` (`public/admin/pengaturan.html`) — **Pengaturan Toko**: Saklar buka/tutup counter, alamat & jam buka, ganti gambar QRIS, serta input **Google Client ID** langsung dari dashboard.

---

## Akun Bawaan untuk Pengujian

- **Admin Dashboard**:
  - Email: `admin@email.com`
  - Kata sandi: `admin123`
- **Akun Pembeli (Opsional)**:
  - Email: `budi@gmail.com`
  - Kata sandi: `budi123`

---

## Menjalankan Secara Lokal

```bash
npm install
npm start
```
Buka browser di `http://localhost:3000` (atau klik 2x file `start.bat` di Windows).

---

## Konfigurasi Database di Vercel

Aplikasi otomatis menggunakan:
- **PostgreSQL (`DATABASE_URL` / `POSTGRES_URL`)** melalui `@neondatabase/serverless` saat dihubungkan dengan integrasi Neon Postgres di Vercel Marketplace (data permanen).
- **SQLite (`database.sqlite`)** saat dijalankan di komputer lokal.
