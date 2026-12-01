<div align="center">

<img src="./docs/banner.svg" alt="KEBAB SIMPANG — Multi-Page Web App & Admin Panel" width="100%" />

<br />

<p>
  <a href="https://kebab-simpang.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Demo-kebab--simpang.vercel.app-f97316?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-16a34a?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-5.3-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/Neon-PostgreSQL-0ea5e9?style=for-the-badge&logo=postgresql&logoColor=white" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/SQLite-Local%20DB-0284c7?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
</p>

</div>

---

# 🥙 KEBAB SIMPANG — Multi-Page Web App & Admin Panel

Website pemesanan online **multi-halaman (multi-page)** dan Dashboard Admin untuk **KEBAB SIMPANG**, dirancang presisi mengikuti mockup UI/UX dengan sistem pembayaran **QRIS kode unik**, keranjang persisten, pelacakan *real-time*, dan arsitektur database siap cloud (**Vercel Postgres / Neon** di cloud & **SQLite** di lokal).

---

## 🗺️ Alur Sistem Pemesanan

```mermaid
flowchart LR
    A["🥙 Pilih Menu & Topping"] --> B["🛒 Checkout Tanpa Wajib Login"]
    B --> C["📱 Bayar QRIS (Kode Unik 3 Digit)"]
    C --> D["📤 Upload Bukti Bayar"]
    D --> E["✅ Verifikasi di Dashboard Admin"]
    E --> F["🚚 Status Pesanan Real-time (4 Tahap)"]
```

---

## 📄 Daftar Halaman (12 Halaman Terpisah)

### 🛍️ Halaman Pelanggan (Tidak Wajib Login untuk Memesan)
1. `/` (`public/index.html`) — **Beranda**: Hero banner, keunggulan layanan, filter Menu Favorit, modal kustomisasi kepedasan & topping, dan Keranjang Kamu.
2. `/menu` (`public/menu.html`) — **Katalog Menu Lengkap**: Pencarian menu, pengurutan harga, filter kategori dinamis, dan keranjang belanja.
3. `/cara-pesan` (`public/cara-pesan.html`) — **Cara Pesan, FAQ & Kontak Counter**: Panduan 4 langkah pemesanan, jam operasional, alamat, dan tombol chat WhatsApp counter.
4. `/lacak` (`public/lacak.html`) — **Lacak & Riwayat Pesanan**: Lacak pesanan menggunakan Nomor Pesanan (`KS-0142`) atau Nomor WhatsApp, serta riwayat otomatis jika login.
5. `/checkout` (`public/checkout.html`) — **Checkout**: Form Data Pemesan (tanpa wajib bikin akun) dan ringkasan belanja.
6. `/pembayaran` (`public/pembayaran.html`) — **Pembayaran QRIS**: Kode QRIS, hitung mundur 30 menit persisten, nominal kode unik 3 digit, dan upload foto bukti bayar terkompresi.
7. `/status` (`public/status.html`) — **Status Pesanan Real-time**: Stepper 4 tahap yang otomatis diperbarui saat Admin memproses pesanan.
8. `/login` (`public/login.html`) — **Login & Daftar Satu Pintu**: Otomatis mengarahkan ke Dashboard Admin jika login menggunakan akun Admin, atau ke akun Pembeli, lengkap dengan tombol **Lanjutkan dengan Google**.

### 🛡️ Halaman Admin (Terproteksi Token — Wajib Login Admin)
9. `/admin` (`public/admin/index.html`) — **Pesanan Masuk**: Statistik KPI real-time, filter status, pencarian pesanan, catatan pembeli, modal verifikasi bukti transfer, dan tombol proses pesanan.
10. `/admin/menu` (`public/admin/menu.html`) — **Kelola Menu & Topping**: Tambah/edit/hapus menu beserta foto, toggle stok Tersedia/Habis, CRUD topping tambahan, dan pengaturan default kepedasan.
11. `/admin/laporan` (`public/admin/laporan.html`) — **Laporan Penjualan**: Ringkasan omzet bersih, grafik menu terlaris, rekap status, ekspor CSV, dan cetak laporan.
12. `/admin/pengaturan` (`public/admin/pengaturan.html`) — **Pengaturan Toko**: Saklar buka/tutup counter, alamat & jam buka, ganti gambar QRIS, serta input **Google Client ID** langsung dari dashboard.

---

## 🔑 Akun Bawaan untuk Pengujian

| Peran | Email | Kata Sandi |
| :--- | :--- | :--- |
| **Admin Dashboard** | `admin@email.com` | `admin123` |
| **Akun Pembeli (Opsional)** | `budi@gmail.com` | `budi123` |

---

## 💻 Menjalankan Secara Lokal

```bash
npm install
npm start
```

Buka browser di `http://localhost:3000` (atau klik 2x file `start.bat` di Windows).

---

## ☁️ Konfigurasi Database di Vercel

Aplikasi otomatis menggunakan arsitektur *hybrid storage*:
- **PostgreSQL (`DATABASE_URL` / `POSTGRES_URL`)** melalui `@neondatabase/serverless` saat dihubungkan dengan integrasi Neon Postgres di Vercel Marketplace (data permanen) + `@vercel/blob` untuk penyimpanan gambar bukti pembayaran/menu.
- **SQLite (`database.sqlite`)** melalui `better-sqlite3` saat dijalankan di komputer lokal tanpa konfigurasi tambahan.

---

<div align="center">
  <sub>Dikembangkan oleh <a href="https://github.com/ikram-daffa"><b>Ikram Daffa</b></a> • Live di <a href="https://kebab-simpang.vercel.app">kebab-simpang.vercel.app</a></sub>
</div>
