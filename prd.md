# PRD — BIMBINGKU (Sistem Manajemen Bimbingan dan Konseling Sekolah)

---
## ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

### 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** **BIMBINGKU**
- **Latar Belakang Masalah:** Pengelolaan layanan Bimbingan dan Konseling (BK) di sekolah sering masih tersebar di buku catatan fisik atau spreadsheet terpisah—mulai dari pendataan siswa, pengajuan jadwal konsultasi, pencatatan sesi konseling rahasia, pemantauan pelanggaran, pembinaan, hingga pembuatan laporan periodik. Akibatnya, pelanggaran berulang siswa sering terlambat terdeteksi, jadwal konsultasi kurang tertata, dan privasi catatan konseling berisiko bocor.
- **Solusi:** Aplikasi Web App & PWA responsif (**BIMBINGKU**) berbasis **React + Vite + Tailwind CSS** dan **Supabase (PostgreSQL, Auth, Storage, RLS)** yang di-hosting penuh di **Vercel**, menyatukan seluruh alur BK secara aman, real-time, dan terstruktur tanpa portal orang tua maupun fitur AI pada tahap MVP.

---

### 2. Peran Pengguna & Matriks Hak Akses
Aplikasi memiliki **5 peran pengguna** yang diatur dengan **Supabase Row Level Security (RLS)**:

| Peran (`role`) | Dashboard & Ruang Lingkup Data | Kewenangan Utama | Batasan Ketat (Keamanan & Privasi) |
| :--- | :--- | :--- | :--- |
| **Admin** | Ringkasan sekolah, status akun, tahun ajaran, notifikasi pelanggaran | Kelola akun pengguna (buat, edit, reset sandi, aktif/nonaktif, impor massal), kelola kelas & tahun ajaran, kelola data & impor siswa, atur identitas/logo sekolah, atur periode & kategori pelanggaran, kelola pengumuman sekolah, lihat notifikasi pelanggaran otomatis | **Tidak dapat** membaca atau menulis isi catatan konseling rahasia (`counseling_sessions`) |
| **Guru BK** | Ringkasan jumlah siswa, jumlah konsultasi, jadwal konsultasi, rekap pelanggaran, notifikasi pelanggaran perlu verifikasi, daftar tindak lanjut | Akses penuh data siswa & kelas, catat & kelola **sesi konseling rahasia**, kelola & setujui/tolak/ubah jadwal konsultasi, catat pembinaan & tindak lanjut + evaluasi + cetak PDF Surat Panggilan/Berita Acara, catat & verifikasi pelanggaran, verifikasi & selesaikan notifikasi otomatis pelanggaran, bagikan ringkasan layanan/perkembangan ke Portal Siswa, cetak seluruh Laporan PDF | Hanya Guru BK berwenang yang dapat mengakses tabel konseling rahasia |
| **Wali Kelas** | Dashboard khusus **1 kelas binaan** (`classes.homeroom_teacher_id`) | Lihat data siswa di kelas binaannya, catat pelanggaran siswa kelasnya, pantau status pembinaan & rekap pelanggaran kelasnya | Hanya melihat siswa kelas binaannya; **tidak dapat** melihat catatan konseling rahasia |
| **Kepala Sekolah** | Dashboard eksekutif agregat seluruh sekolah | Pantau statistik jumlah siswa, rekap pelanggaran per kelas/kategori, statistik aktivitas layanan BK & pembinaan, cetak Laporan PDF rekap sekolah | Hanya baca (*read-only* rekap/monitoring); **tidak dapat** membuka isi catatan konseling rahasia |
| **Siswa** | Portal Siswa pribadi | Ajukan konsultasi mandiri (kategori & alasan), lihat status pengajuan & jadwal konsultasi yang disetujui, lihat riwayat layanan & perkembangan pribadi yang **disetujui/dibagikan Guru BK**, lihat riwayat pelanggaran pribadi, lihat pengumuman sekolah | Hanya melihat data miliknya sendiri (`student_id` terhubung ke `auth.uid()`); **tidak dapat** melihat data siswa lain atau catatan rahasia konseling |

---

### 3. Arsitektur & Lingkungan Kerja
- **Arsitektur Modular:**
  - **Frontend (`src/`):** React + TypeScript + Vite + Tailwind CSS + Lucide React (ikon SVG minimalis) + `vite-plugin-pwa` (PWA manifest & service worker untuk akses HP, tablet, dan laptop).
  - **Backend & Database:** Supabase PostgreSQL + Supabase Auth + Supabase Storage (bucket `school-assets` untuk logo sekolah & avatar) + Database Triggers & Functions untuk penomoran otomatis dan deteksi ambang pelanggaran.
  - **Serverless API (`api/` di Vercel):** Vercel Serverless Functions (`api/admin/users.ts`, `api/admin/import-students.ts`) menggunakan `SUPABASE_SERVICE_ROLE_KEY` (hanya tersimpan di environment variable server Vercel) untuk pembuatan/reset/hapus akun Auth pengguna oleh Admin tanpa mengakhiri sesi Admin dan tanpa mengekspos kunci rahasia ke browser.
  - **Ekspor PDF (`src/utils/pdf/`)**: Berjalan langsung di sisi klien dengan `jspdf` + `jspdf-autotable` sehingga 100% kompatibel di Vercel tanpa dependensi server lokal.
  - **Impor Data Siswa (`src/utils/import/`)**: Parsing Excel (`.xlsx`) dan CSV via `xlsx` (SheetJS) dengan pratinjau validasi baris sebelum disimpan ke database.

---

### 4. Alur Kerja Aplikasi (User Flow Utama)
1. **Login & Pengarahan Peran:** Pengguna membuka BIMBINGKU (Web/PWA) → Login via Supabase Auth → Sistem membaca profil & `role` → Mengarahkan otomatis ke dashboard sesuai peran.
2. **Pengaturan Awal & Data Master (Admin):** Admin mengisi Identitas & Logo Sekolah, mengaktifkan Tahun Ajaran & Semester, membuat Kelas + menetapkan Wali Kelas, mengatur Kategori Pelanggaran & Periode Penghitungan Pelanggaran, lalu membuat/mengimpor Akun & Data Siswa.
3. **Alur Konsultasi Mandiri Siswa ↔ Guru BK:**
   - Siswa mengajukan konsultasi (kategori, alasan, usulan waktu) → Status `diajukan`.
   - Guru BK menerima notifikasi/daftar antrean → Mengubah status menjadi `disetujui` (tentukan jadwal final & lokasi), `dijadwalkan_ulang`, atau `ditolak` dengan catatan alasan.
   - Siswa melihat status terbaru dan jadwal yang telah disetujui di Portal Siswa.
4. **Alur Pencatatan Konseling Rahasia & Portal Siswa:**
   - Guru BK mencatat sesi konseling (`KSL-YYYYMM-XXX`) beserta topik, catatan rahasia, hasil, dan rencana pendampingan.
   - Secara default catatan tersimpan tertutup rapat hanya untuk Guru BK. Jika ada ringkasan aman yang layak dilihat siswa, Guru BK mengisi ringkasan perkembangan pada tabel terpisah (`student_shared_records`) dan mencentang persetujuan tampil di Portal Siswa.
5. **Alur Pembinaan, Evaluasi & Cetak Berita Acara:**
   - Guru BK mencatat tindakan pembinaan (`PMB-YYYYMM-XXX`), rencana tindak lanjut, jadwal evaluasi, dan memperbarui status (`direncanakan` → `berjalan` → `evaluasi` → `selesai`).
   - Dari baris pembinaan, Guru BK dapat mencetak **Berita Acara / Surat Panggilan Pembinaan (PDF)** secara instan.
6. **Alur Pelanggaran & Notifikasi Otomatis (≥ 3x per Periode):**
   - Guru BK atau Wali Kelas mencatat pelanggaran (`PLG-YYYYMM-XXX`) dengan kategori, tanggal kejadian, dan deskripsi.
   - Trigger PostgreSQL langsung menghitung total pelanggaran aktif (non-ditolak) siswa dalam periode yang dikonfigurasi Admin.
   - Jika hitungan mencapai `≥ 3` (atau sesuai ambang konfigurasi), database otomatis membuat 1 record di `violation_notifications` dengan constraint unik `(student_id, period_key, threshold_reached)` agar **tidak pernah duplikat** pada periode yang sama.
   - Notifikasi muncul di dashboard **Guru BK** dan **Admin**.
   - Guru BK memverifikasi catatan pelanggaran & notifikasi → menindaklanjuti (dapat langsung menautkan ke catatan pembinaan) → barulah status notifikasi boleh ditandai `selesai`. **Tidak ada pengiriman notifikasi kepada orang tua.**
7. **Alur Laporan PDF:**
   - Guru BK / Kepala Sekolah / Admin (sesuai kewenangan) membuka menu Laporan → memilih jenis laporan (Laporan Konsultasi, Laporan Pembinaan, Rekap Pelanggaran, atau Aktivitas Layanan BK) → memfilter berdasarkan Siswa, Kelas, dan Rentang Periode → mengunduh PDF ber-kop sekolah.

---

### 5. Desain Basis Data (Supabase PostgreSQL)
Seluruh tabel dilindungi Row Level Security (RLS):

1. **`profiles`**
   - `id` (uuid PK, ref `auth.users`), `full_name` (text), `email` (text), `role` (`admin` | `guru_bk` | `wali_kelas` | `kepala_sekolah` | `siswa`), `nip_nis` (text), `phone` (text), `is_active` (boolean), `created_at`, `updated_at`.
2. **`school_settings`**
   - `id` (uuid PK), `school_name` (text), `npsn` (text), `address` (text), `phone` (text), `email` (text), `principal_name` (text), `principal_nip` (text), `logo_url` (text), `violation_period_type` (`monthly` | `semester` | `academic_year` | `custom`), `violation_period_start` (date), `violation_period_end` (date), `violation_threshold` (int, default `3`), `updated_at`.
3. **`academic_years`**
   - `id` (uuid PK), `name` (text, mis. `2026/2027`), `semester` (`Ganjil` | `Genap`), `start_date` (date), `end_date` (date), `is_active` (boolean), `created_at`.
4. **`classes`**
   - `id` (uuid PK), `academic_year_id` (uuid FK), `name` (text, mis. `XI IPA 2`), `grade_level` (text), `homeroom_teacher_id` (uuid FK `profiles` nullable), `created_at`.
5. **`students`**
   - `id` (uuid PK), `user_id` (uuid FK `profiles` nullable unique), `class_id` (uuid FK `classes`), `nis` (text unique), `nisn` (text), `full_name` (text), `gender` (`L` | `P`), `birth_date` (date), `address` (text), `phone` (text), `guardian_name` (text), `guardian_phone` (text), `status` (`aktif` | `lulus` | `pindah` | `nonaktif`), `created_at`, `updated_at`.
6. **`counseling_sessions`** *(RAHASIA — RLS: hanya `guru_bk`)*
   - `id` (uuid PK), `code` (text unique, `KSL-YYYYMM-XXX`), `student_id` (uuid FK `students`), `counselor_id` (uuid FK `profiles`), `session_date` (date), `service_type` (text), `topic` (text), `confidential_notes` (text), `counseling_result` (text), `accompaniment_plan` (text), `created_at`, `updated_at`.
7. **`student_shared_records`** *(Tampil di Portal Siswa jika `is_approved = true`)*
   - `id` (uuid PK), `student_id` (uuid FK `students`), `counselor_id` (uuid FK `profiles`), `source_type` (`layanan` | `perkembangan`), `record_date` (date), `title` (text), `shared_summary` (text), `is_approved` (boolean default `true`), `created_at`, `updated_at`.
8. **`consultation_requests`**
   - `id` (uuid PK), `code` (text unique, `KNS-YYYYMM-XXX`), `student_id` (uuid FK `students`), `counselor_id` (uuid FK `profiles`), `category` (text), `reason` (text), `preferred_date` (date), `preferred_time` (text), `scheduled_at` (timestamptz), `location` (text), `status` (`diajukan` | `disetujui` | `dijadwalkan_ulang` | `ditolak` | `selesai` | `dibatalkan`), `counselor_response` (text), `created_at`, `updated_at`.
9. **`coaching_records`**
   - `id` (uuid PK), `code` (text unique, `PMB-YYYYMM-XXX`), `student_id` (uuid FK `students`), `counselor_id` (uuid FK `profiles`), `coaching_date` (date), `title` (text), `action_taken` (text), `follow_up_plan` (text), `evaluation_date` (date), `status` (`direncanakan` | `berjalan` | `evaluasi` | `selesai`), `evaluation_notes` (text), `is_shared_with_student` (boolean default `false`), `created_at`, `updated_at`.
10. **`violation_categories`**
    - `id` (uuid PK), `name` (text), `severity` (`ringan` | `sedang` | `berat`), `description` (text), `is_active` (boolean default `true`), `created_at`.
11. **`violations`**
    - `id` (uuid PK), `code` (text unique, `PLG-YYYYMM-XXX`), `student_id` (uuid FK `students`), `category_id` (uuid FK `violation_categories`), `recorded_by` (uuid FK `profiles`), `incident_date` (date), `description` (text), `verification_status` (`menunggu` | `terverifikasi` | `ditolak`), `verified_by` (uuid FK `profiles`), `verified_at` (timestamptz), `verification_notes` (text), `created_at`, `updated_at`.
12. **`violation_notifications`**
    - `id` (uuid PK), `student_id` (uuid FK `students`), `period_key` (text), `period_start` (date), `period_end` (date), `threshold_reached` (int), `violation_count` (int), `status` (`baru` | `diverifikasi` | `selesai`), `verified_by` (uuid FK `profiles`), `verified_at` (timestamptz), `follow_up_notes` (text), `coaching_record_id` (uuid FK `coaching_records`), `created_at`, `updated_at`. *(Constraint unik: `UNIQUE(student_id, period_key, threshold_reached)`)*.
13. **`school_announcements`**
    - `id` (uuid PK), `title` (text), `content` (text), `target_role` (`all` | `siswa` | `guru`), `is_published` (boolean), `created_by` (uuid FK `profiles`), `published_at` (timestamptz), `created_at`.

---

### 6. Aturan Validasi & Logika Khusus
- **Penomoran Otomatis Sekuensial (`PREFIX-YYYYMM-XXX`):** Dihasilkan di sisi database via PostgreSQL Function (`generate_doc_code(prefix, table_name)`) dengan *advisory/table lock* + scan nilai `MAX + 1` pada bulan berjalan (bukan count baris) agar kebal duplikasi meski ada data dihapus atau simpan bersamaan.
- **Anti-Duplikasi Notifikasi Pelanggaran:** Trigger PostgreSQL menghitung pelanggaran berstatus selain `ditolak` dalam periode aktif dari `school_settings`. Menggunakan `ON CONFLICT (student_id, period_key, threshold_reached) DO UPDATE` sehingga 1 siswa pada 1 periode dan ambang yang sama hanya menghasilkan 1 notifikasi aktif.
- **Gerbang Verifikasi Guru BK:** Di level database (trigger/constraint) dan UI, status `violation_notifications` tidak dapat diubah ke `selesai` apabila `verified_by` masih kosong atau status belum `diverifikasi` oleh `guru_bk`.
- **Pencarian, Filter & Pagination Backend:** Seluruh daftar siswa, konseling, konsultasi, pembinaan, pelanggaran, dan notifikasi memakai query Supabase server-side (`.range(offset, offset + limit - 1)` + filter kolom + `.ilike()`), dikombinasikan dengan cache memori klien dan invalidasi otomatis saat mutasi data.
- **Keamanan Input & UI:** Validasi formulir di sisi klien & database, loading state dengan anti-deadlock (`try/finally`), pesan error ramah pengguna, serta modal konfirmasi kustom sebelum menghapus data.

---

### 7. Rencana Antarmuka & Navigasi (BIMBINGKU Design System)
- **Gaya Desain & Token Visual (Sesuai Referensi Desain Pengguna):**
  - **Estetika:** Minimalism & Modern SaaS yang tenang, empatik, dan profesional.
  - **Palet Warna:**
    - Kanvas Latar: Gradasi halus `canvas-start` (`#DCE6F5`) → `background` (`#E8EFFA`) → `canvas-end` (`#EFF4FC`).
    - Sidebar Desktop & Drawer Mobile: Gradasi biru bercahaya `sidebar-start` (`#1F355E`) → `sidebar-end` (`#345491`), menu aktif `sidebar-active` (`#4666E5`), teks putih bersih.
    - Kartu & Permukaan: `surface-elevated` (`#FFFFFF/90`) dengan border `outline-variant` (`#DCE5F2`), `rounded-md` (`16px`) / `rounded` (`12px`), bayangan halus tanpa glassmorphism berlebihan.
    - Aksen & Semantik: `primary` (`#243B64`), `accent-rose` (`#C94256`), `accent-violet` (`#6C63FF`), `success` (`#15803D`), `warning` (`#B45309`), `error` (`#B91C1C`).
  - **Tipografi & Ikonografi:** `Plus Jakarta Sans` (judul, metrik `tabular-nums`, label), `Source Sans 3` (teks isi & tabel), `Source Code Pro` (NIS/NISN & kode dokumen), dan ikon vektor **Lucide**.
- **Navigasi:**
  - **Desktop / Tablet (`lg+`):** Sidebar kiri bergradasi biru (`256px` dapat diciutkan menjadi `80px`) lengkap dengan kartu profil pengguna di bagian bawah + Topbar sapaan personal, dropdown notifikasi verifikasi BK, tombol aksi utama, dan bilah pencarian cepat.
  - **Mobile (HP):** Topbar ringkas + tombol drawer menu navigasi penuh + bilah navigasi bawah untuk akses cepat jempol pada menu utama.
  - **Portal Siswa:** Tata letak terfokus (`max-w-6xl`) yang bersih, ramah siswa, dan nyaman di HP maupun laptop.
- **Daftar Halaman:**
  1. `/login` — Halaman masuk responsif dengan branding sekolah dari `school_settings`.
  2. `/dashboard` — Menyesuaikan otomatis berdasarkan 5 peran (Guru BK, Admin, Wali Kelas, Kepala Sekolah, Siswa).
  3. `/students` & `/classes` — Manajemen Siswa (CRUD, filter kelas, impor Excel/CSV + template) & Manajemen Kelas/Tahun Ajaran.
  4. `/counseling` — Pencatatan Konseling Rahasia & Pengelolaan Ringkasan Dibagikan ke Siswa *(khusus Guru BK)*.
  5. `/consultations` — Pengajuan & Jadwal Konsultasi (mode kelola Guru BK & mode pengajuan mandiri Siswa).
  6. `/coaching` — Pembinaan, Tindak Lanjut, Evaluasi & Cetak PDF Berita Acara / Surat Panggilan.
  7. `/violations` — Pencatatan Pelanggaran, Verifikasi Catatan, & Daftar Notifikasi Otomatis Pelanggaran.
  8. `/reports` — Pusat Ekspor Laporan PDF (Konsultasi, Pembinaan, Rekap Pelanggaran, Aktivitas Layanan BK) dengan filter siswa, kelas, periode.
  9. `/announcements` — Pengumuman & Pemberitahuan Sekolah.
  10. `/settings` — Pengaturan Sekolah (identitas, logo, tahun ajaran, periode pelanggaran, kategori pelanggaran) & Manajemen Akun Pengguna.

---

### 8. Kriteria Pengujian (Checklist Verifikasi)
- [ ] Login berhasil untuk ke-5 peran dan masing-masing diarahkan ke dashboard yang sesuai.
- [ ] RLS Verified: Akun `siswa`, `wali_kelas`, `kepala_sekolah`, dan `admin` ditolak / menerima 0 baris jika mencoba query `counseling_sessions`.
- [ ] RLS Verified: `wali_kelas` hanya melihat data siswa di kelas binaannya; `siswa` hanya melihat data pribadinya dan ringkasan yang disetujui Guru BK.
- [ ] Admin berhasil membuat akun pengguna baru via UI tanpa keluar dari sesi Admin.
- [ ] Impor data siswa via CSV/XLSX berhasil memvalidasi pratinjau dan menyimpan siswa baru ke kelas tujuan.
- [ ] Mencatat pelanggaran ke-3 pada periode aktif memicu tepat 1 notifikasi otomatis di dashboard Guru BK & Admin; pelanggaran ke-4 tidak membuat notifikasi duplikat.
- [ ] Notifikasi pelanggaran tidak bisa ditandai `selesai` sebelum diverifikasi oleh Guru BK.
- [ ] Pengajuan konsultasi siswa muncul di antrean Guru BK, dapat disetujui/ubah/tolak, dan statusnya ter-update di Portal Siswa.
- [ ] Ekspor Laporan PDF (Konsultasi, Pembinaan, Rekap Pelanggaran, Aktivitas Layanan BK) dan cetak Berita Acara Pembinaan menghasilkan dokumen PDF rapi dengan data terfilter.
- [ ] Aplikasi ter-build bersih (`npm run build`) dan siap di-deploy ke Vercel dengan PWA aktif.

---
## ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
- **Status Arsitektur & Lingkungan Aktif:** Terimplementasi & Terverifikasi di arsitektur **Vercel + Neon PostgreSQL** (`@neondatabase/serverless` + JWT `HttpOnly` cookie + `crypto.scrypt`, PWA aktif, tanpa ketergantungan Supabase).
- **Sistem Desain Aktif:** Luminous Blue Gradient Sidebar (`#1F355E` → `#345491`, active `#4666E5`), Cool Mist Canvas (`#DCE6F5` → `#EFF4FC`), Elevated White Cards (`#FFFFFF/90`), Tipografi `Plus Jakarta Sans` + `Source Sans 3` + `Source Code Pro`, ikon Lucide.
- **Skema Kolom Database Terkini:** 13 tabel inti di `db/migrations/001_init_neon.sql` (`profiles` dengan `password_hash` & `avatar_url`, `school_settings` dengan `logo_url` & `login_banner_url`, `academic_years`, `classes`, `students`, `counseling_sessions`, `student_shared_records`, `consultation_requests`, `coaching_records`, `violation_categories`, `violations`, `violation_notifications`, `school_announcements`) dengan fungsi penomoran otomatis dan trigger deteksi pelanggaran.
- **Logika Bisnis & Formula Hitung Berlaku:**
  - Seluruh akses database melalui Vercel Serverless Functions (`/api/*`) yang memverifikasi cookie JWT dan menegakkan hak akses 5 peran (`counseling_sessions` khusus `guru_bk`, Wali Kelas khusus kelas binaannya, Siswa hanya data pribadinya & ringkasan disetujui BK).
  - Zona waktu standar sistem menggunakan **Waktu Indonesia Barat (`Asia/Jakarta` / WIB)** di frontend dan backend API.
  - Setiap pengguna dapat memperbarui profil, foto profil (`avatar_url`), dan kata sandi mandiri melalui `/profile`; Admin dapat mengatur banner foto halaman login (`login_banner_url`).
  - Ambang notifikasi pelanggaran otomatis default `>= 3` kejadian (non-ditolak) dalam rentang periode aktif pada `school_settings`, dengan constraint unik `(student_id, period_key, threshold_reached)`.
  - Penomoran dokumen sekuensial `KSL/KNS/PMB/PLG-YYYYMM-XXX` via PostgreSQL advisory lock + `MAX + 1`.
- **Log Pembaruan Resmi:** Penambahan **Skeleton Screen Loading** dengan animasi `@keyframes shimmer` (`ProfileCardSkeleton`, `DashboardSkeleton`, `TableSkeleton`, `AppBootSkeleton`) di seluruh halaman; penyempurnaan copy UI profesional, Pengaturan Profil Akun (`/profile`), waktu otomatis Indonesia (`WIB`), dan Banner Foto Login.
