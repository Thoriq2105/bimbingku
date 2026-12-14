# Panduan Deployment BIMBINGKU (Vercel + Neon PostgreSQL)

## 1. Setup Database Neon PostgreSQL
1. Buat project & database baru di [Neon](https://neon.tech).
2. Buka **SQL Editor** di dashboard Neon Anda.
3. Salin seluruh isi file `db/migrations/001_init_neon.sql`, tempel di SQL Editor, lalu klik **Run**.
   - Script ini otomatis membuat 13 tabel PostgreSQL, fungsi & trigger penomoran dokumen (`KSL/KNS/PMB/PLG-YYYYMM-XXX`), trigger notifikasi pelanggaran otomatis (≥ 3x), dan data awal kategori pelanggaran serta pengaturan sekolah.
4. Salin **Connection String** Neon (pastikan berakhiran `?sslmode=require`).

## 2. Environment Variables di Vercel
Saat mengimpor repository ini ke **Vercel**, tambahkan 2 environment variables berikut di **Project Settings → Environment Variables**:

| Key | Lokasi Penggunaan | Nilai |
| :--- | :--- | :--- |
| `DATABASE_URL` | Vercel Serverless API (`/api/*`) | Connection String PostgreSQL dari Neon (`postgresql://...sslmode=require`) |
| `JWT_SECRET` | Vercel Serverless API (`/api/*`) | String acak rahasia minimal 32 karakter untuk menandatangani cookie sesi login |

*(Tidak ada credential database yang ditaruh di frontend `VITE_*` sehingga koneksi ke Neon 100% aman di server).*

## 3. Deploy ke Vercel
- Framework Preset: **Vite**
- Build Command: `npm run build`
- Output Directory: `dist`
- File `vercel.json` sudah mengatur routing SPA React Router agar tidak bentrok dengan `/api/*` maupun file PWA (`manifest.webmanifest`, `sw.js`).

## 4. Setup Akun Administrator Pertama Setelah Deploy
1. Buka URL aplikasi Vercel Anda (otomatis diarahkan ke `/login`).
2. Karena tabel `profiles` masih kosong, halaman login otomatis menampilkan form **Setup Akun Administrator Awal**.
3. Isi Nama Lengkap, Email, dan Kata Sandi Admin pertama Anda lalu klik **Buat Akun Admin & Masuk**.
4. Setelah masuk:
   - Buka **Pengaturan → Identitas & Logo Sekolah** untuk mengisi profil sekolah & mengunggah logo (tersimpan otomatis sebagai gambar terkompresi di Neon).
   - Buka **Pengaturan → Manajemen Akun & Peran** untuk membuat akun **Guru BK**, **Wali Kelas**, **Kepala Sekolah**, dan **Siswa**.
   - Buka **Data Kelas** untuk membuat kelas dan menetapkan Wali Kelas, lalu tambahkan/impor siswa di **Data Siswa**.
