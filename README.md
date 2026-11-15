# KEBAB SIMPANG - Web Application & Mockup Reproduksi

Website pemesanan online dan panel admin untuk **KEBAB SIMPANG**, dibuat **100% sama persis** dan presisi sesuai dengan rancangan UI/UX pada file `KEBAB SIMPANG - Web Mockup.pdf`.

---

## 📌 Halaman & Fitur Sesuai PDF (8 Halaman Lengkap)

Website ini mencakup seluruh 8 tampilan yang terdapat di dalam dokumen PDF:

1. **Halaman 1: Beranda & Menu Favorit (Customer View)**
   - Header dengan Logo `KS KEBAB SIMPANG`, menu navigasi (*Beranda, Menu, Cara Pesan, Kontak*), dan tombol pill `Keranjang · 2`.
   - Hero Section: Tagline *"Kebab hangat, tinggal pesan online."*, deskripsi, tombol *Pesan Sekarang* & *Lihat Menu*, serta 3 poin keunggulan (*Bayar pakai QRIS*, *Cek status pesanan*, *Siap 5-10 menit*).
   - Foto hero asli beresolusi tinggi yang diekstrak langsung dari file PDF.
   - Menu Favorit dengan filter kategori: *Semua*, *Kebab*, dan *Burger*.
   - Grid 4 menu utama:
     - **Kebab Mini** (Rp 5.000)
     - **Kebab Large** (Rp 10.000)
     - **Kebab Black** (Rp 12.000)
     - **Burger** (Rp 8.000)
   - Sidebar Sticky *Keranjang Kamu* (2 item: Kebab Large & Burger, subtotal Rp 20.000, catatan ambil di counter, tombol *Lanjut ke Pembayaran*).
   - Footer gelap dengan hak cipta `© 2026 KEBAB SIMPANG`.

2. **Halaman 2: Modal Kustomisasi Menu (Popup)**
   - Modal detail Kebab Large dengan foto header dan tombol tutup `×`.
   - Harga Rp 10.000 dengan deskripsi lengkap.
   - Pilihan wajib *Tingkat kepedasan*: **Pedas**, **Sedang** *(terpilih default)*, **Tidak pedas**.
   - Pilihan opsional *Tambah topping*:
     - **Keju** (+ Rp 2.000) *(terpilih default)*
     - **Telor** (+ Rp 3.000)
   - Stepper jumlah item (`- 1 +`).
   - Tombol dinamis: `Tambah ke Keranjang · Rp 12.000` (terhitung otomatis dari harga dasar + topping).

3. **Halaman 3: Checkout**
   - Header dengan tautan `← Kembali ke menu`.
   - Stepper proses checkout: *1 Keranjang (selesai)* -> *2 Data & Pembayaran (aktif)* -> *3 Selesai*.
   - Form Data Pemesan: input WhatsApp (`0812 3456 7890`), kotak info *Ambil di counter KEBAB SIMPANG*, dan input *Catatan (opsional)*.
   - Pilihan metode pembayaran: *QRIS* dengan keterangan kode unik 3 digit.
   - Ringkasan Pesanan lengkap dengan catatan estimasi 5-10 menit.
   - Tombol `Lanjut Bayar dengan QRIS`.

4. **Halaman 4: Pembayaran QRIS**
   - Header dengan nomor pesanan `#KS-0143`.
   - Banner hitung mundur: `• Selesaikan pembayaran dalam 29:41` (dengan countdown timer aktif yang terus berjalan).
   - Kartu QR Code resmi KEBAB SIMPANG (ekstrak asli dari PDF).
   - Rincian total bayar: **Rp 20.137** (Subtotal Rp 20.000 + Kode unik Rp 137).
   - Area drag & drop / klik upload bukti bayar (*Upload Bukti Pembayaran*) dengan preview gambar.
   - Tombol `Kirim Bukti Pembayaran`.

5. **Halaman 5: Status Pesanan (Tracking)**
   - Judul nomor pesanan besar: **KS-0143**.
   - Label status: `• Menunggu konfirmasi`.
   - Stepper 4 tahap:
     1. Bukti terkirim *(selesai)*
     2. Konfirmasi pembayaran *(aktif)*
     3. Pesanan diproses
     4. Siap diambil
   - Kotak informasi admin sedang memeriksa pembayaran dengan nomor WA disamarkan (`0812 •••• 7890`).
   - Rincian pesanan dan total dibayar Rp 20.137.
   - Tombol `Pesan Lagi` untuk kembali memesan.

6. **Halaman 6: Admin Panel - Pesanan Masuk**
   - Sidebar gelap dengan navigasi: *Pesanan Masuk (aktif)*, *Kelola Menu*, *Laporan Penjualan*, *Pengaturan*, serta profil akun *Admin*.
   - 4 Kartu KPI:
     - Pesanan hari ini: **24**
     - Perlu diproses: **3** (angka biru)
     - Siap diambil: **1** (angka hijau)
     - Pendapatan hari ini: **Rp 360.000** (angka merah)
   - Pencarian nomor pesanan dan filter tab (*Semua*, *Perlu konfirmasi*, *Diproses*, *Siap diambil*).
   - Tabel pesanan lengkap (#KS-0142, #KS-0141, #KS-0140, #KS-0139, #KS-0138) dengan tombol aksi interaktif (*Konfirmasi*, *Tandai siap*, *Selesai*).
   - Tautan `Lihat bukti` yang membuka modal preview struk pembayaran.

7. **Halaman 7: Admin Panel - Kelola Menu**
   - Halaman manajemen menu, harga, dan ketersediaan.
   - Tombol `+ Tambah Menu` yang memunculkan modal tambah menu.
   - Tabel 4 menu dengan saklar (*toggle switch*) ketersediaan barang yang dapat diaktifkan/dinonaktifkan secara interaktif.
   - Tombol `Edit` dan `Hapus` pada tiap baris menu.
   - Bagian *Topping (opsional)* untuk Keju & Telor dengan switch dan tombol edit.
   - Pilihan pengaturan level kepedasan.

8. **Halaman 8: Portal Login Bersama (Unified Login: Admin & Pengguna)**
   - Tampilan split 50/50: sisi kiri foto latar hero dengan overlay elegan dan teks *"Portal Masuk KEBAB SIMPANG - Satu Pintu Masuk"*.
   - Sisi kanan kartu login terpadu: **1 form login yang sama** untuk peran Admin maupun Pengguna.
   - **Pemisahan Role Otomatis**:
     - **Role Admin** (`admin@email.com` / kata sandi: `password123`): Otomatis diarahkan ke **Panel Admin** (*Pesanan Masuk* & *Kelola Menu*).
     - **Role Pengguna** (`user@email.com` / kata sandi: `password123` atau akun kustom): Otomatis diarahkan ke **Beranda Pelanggan** dengan status akun, avatar, dan dropdown profil aktif.
   - **Tombol Coba Cepat (1-Click Demo Fill)**:
     - `🛡️ Role Admin` -> mengisi otomatis `admin@email.com` & `password123`.
     - `👤 Role Pengguna` -> mengisi otomatis `user@email.com` & `password123`.
   - **Fitur Login Google (Khusus Pengguna)**:
     - Tombol *"Lanjutkan dengan Google"* dengan logo resmi Google SVG multi-warna.
     - Modal pemilihan akun Google interaktif (Budi Santoso, Siti Rahma, atau akun kustom).
     - Menghubungkan akun Google langsung ke sesi Pengguna lengkap dengan avatar Google dan badge verifikasi.
   - **Proteksi Akses (Role Access Control)**:
     - Jika Pengguna biasa mencoba mengakses halaman Admin, sistem menampilkan modal pembatasan akses (*Akses Khusus Admin*) dengan opsi kembali ke beranda atau login ulang sebagai Admin.
   - **Fitur Show/Hide Password** & **Floating Toast Notification**.

---

## 🚀 Cara Menjalankan Website

Anda dapat membuka website ini dengan dua cara mudah:

### Cara 1: Langsung Buka File HTML (Paling Cepat & Praktis)
1. Buka folder proyek ini di Windows Explorer:
   `c:\Users\SPC STYLE 5\OneDrive\Documents\tugas sekolah\ui_ux`
2. **Klik ganda** pada file **`index.html`**.
3. Website akan langsung terbuka sempurna di Google Chrome / browser default Anda tanpa perlu instalasi apa pun!

---

### Cara 2: Menjalankan Local Web Server (Node.js)
1. Buka PowerShell atau Terminal pada folder ini.
2. Jalankan perintah:
   ```bash
   node server.js
   ```
3. Buka browser dan kunjungi:
   **`http://localhost:3000`**

---

## 💡 Alur Navigasi Website

Seluruh alur website berfungsi penuh secara alami:
- **Alur Pemesanan Pelanggan**:
  - Klik `+ Tambah` pada menu -> Modal kustomisasi terbuka -> Pilih tingkat kepedasan & topping -> Tambah ke keranjang -> Checkout -> QRIS -> Kirim Bukti -> Status Pesanan Realtime.
- **Alur Autentikasi & Akun**:
  - Klik tombol `Masuk` di navbar -> Pilih masuk sebagai Admin atau Pengguna (atau login instan dengan Google) -> Sesi tersimpan otomatis.
- **Alur Panel Admin**:
  - Admin dapat mengelola pesanan masuk, memverifikasi pembayaran (`Lihat bukti`), mengubah status pesanan (*Perlu Konfirmasi* -> *Diproses* -> *Siap diambil* -> *Selesai*), serta mengelola ketersediaan & harga menu di halaman Kelola Menu.

