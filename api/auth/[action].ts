import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  clearAuthCookie,
  getSessionProfile,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signSessionToken,
  verifyPassword,
  type AuthProfile,
  type UserRole,
} from '../_lib/auth.js';
import { isDatabaseConfigured, queryOne } from '../_lib/db.js';

interface ProfileRow extends AuthProfile {
  password_hash: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || '');

  if (action === 'login') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    try {
      const { email, password } = req.body || {};
      if (!email || !password) return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });

      const user = await queryOne<ProfileRow>(
        `SELECT * FROM public.profiles WHERE LOWER(email) = $1 LIMIT 1`,
        [String(email).trim().toLowerCase()]
      );
      if (!user || !verifyPassword(String(password), user.password_hash)) {
        return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      }
      if (!user.is_active) {
        return res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Administrator.' });
      }

      const token = await signSessionToken({ id: user.id, role: user.role as UserRole });
      setAuthCookie(res, token);
      const { password_hash: _ignored, ...safeProfile } = user;
      return res.status(200).json({ profile: safeProfile });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Terjadi kesalahan saat login.' });
    }
  }

  if (action === 'logout') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    clearAuthCookie(res);
    return res.status(200).json({ ok: true });
  }

  if (action === 'me') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    if (!isDatabaseConfigured()) {
      return res.status(200).json({
        configured: false,
        needsBootstrap: false,
        profile: null,
        studentRecord: null,
        homeroomClass: null,
        schoolSettings: null,
        activeAcademicYear: null,
      });
    }

    try {
      const [countRow, schoolSettings, activeAcademicYear, profile] = await Promise.all([
        queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.profiles`),
        queryOne(`SELECT * FROM public.school_settings LIMIT 1`),
        queryOne(`SELECT * FROM public.academic_years WHERE is_active = true LIMIT 1`),
        getSessionProfile(req),
      ]);

      const needsBootstrap = Number(countRow?.total || 0) === 0;
      let studentRecord = null;
      let homeroomClass = null;

      if (profile?.role === 'siswa') {
        studentRecord = await queryOne(
          `SELECT s.*,
            json_build_object('id', c.id, 'name', c.name, 'grade_level', c.grade_level, 'homeroom_teacher_id', c.homeroom_teacher_id) AS class_info
           FROM public.students s
           LEFT JOIN public.classes c ON c.id = s.class_id
           WHERE s.user_id = $1 LIMIT 1`,
          [profile.id]
        );
      } else if (profile?.role === 'wali_kelas') {
        homeroomClass = await queryOne(
          `SELECT c.*,
            json_build_object('id', ay.id, 'name', ay.name, 'semester', ay.semester, 'start_date', ay.start_date, 'end_date', ay.end_date, 'is_active', ay.is_active) AS academic_year
           FROM public.classes c
           LEFT JOIN public.academic_years ay ON ay.id = c.academic_year_id
           WHERE c.homeroom_teacher_id = $1 LIMIT 1`,
          [profile.id]
        );
      }

      return res.status(200).json({
        configured: true,
        needsBootstrap,
        profile,
        studentRecord,
        homeroomClass,
        schoolSettings,
        activeAcademicYear,
      });
    } catch (err) {
      return res.status(500).json({ configured: true, error: err instanceof Error ? err.message : 'Gagal memuat sesi.' });
    }
  }

  if (action === 'bootstrap') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    try {
      const countRow = await queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.profiles`);
      if (Number(countRow?.total || 0) > 0) {
        return res.status(403).json({ error: 'Akun Administrator sudah ada. Silakan masuk melalui halaman login.' });
      }

      const { full_name, email, password } = req.body || {};
      if (!full_name || !email || !password || String(password).length < 6) {
        return res.status(400).json({ error: 'Nama lengkap, email, dan kata sandi (min. 6 karakter) wajib diisi.' });
      }

      const created = await queryOne<AuthProfile>(
        `INSERT INTO public.profiles (full_name, email, password_hash, role, nip_nis, is_active)
         VALUES ($1, $2, $3, 'admin', 'ADMIN-001', true)
         RETURNING id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at`,
        [String(full_name).trim(), String(email).trim().toLowerCase(), hashPassword(String(password))]
      );
      if (!created) return res.status(500).json({ error: 'Gagal membuat akun Administrator pertama.' });

      const token = await signSessionToken({ id: created.id, role: 'admin' });
      setAuthCookie(res, token);
      return res.status(201).json({ profile: created });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal setup admin awal.' });
    }
  }

  if (action === 'profile') {
    if (req.method !== 'PATCH') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    try {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      const { full_name, phone, avatar_url, current_password, new_password } = req.body || {};
      const sets: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (full_name !== undefined) {
        const cleanName = String(full_name).trim();
        if (!cleanName) return res.status(400).json({ error: 'Nama lengkap tidak boleh kosong.' });
        sets.push(`full_name = $${idx++}`);
        params.push(cleanName);
      }
      if (phone !== undefined) {
        sets.push(`phone = $${idx++}`);
        params.push(phone ? String(phone).trim() : null);
      }
      if (avatar_url !== undefined) {
        const cleanAvatar = String(avatar_url || '').trim();
        if (cleanAvatar.length > 600000) {
          return res.status(400).json({ error: 'Ukuran foto profil terlalu besar.' });
        }
        sets.push(`avatar_url = $${idx++}`);
        params.push(cleanAvatar || null);
      }

      if (new_password) {
        if (!current_password) {
          return res.status(400).json({ error: 'Masukkan kata sandi saat ini untuk mengubah kata sandi.' });
        }
        if (String(new_password).length < 6) {
          return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        }
        const row = await queryOne<{ password_hash: string }>(
          `SELECT password_hash FROM public.profiles WHERE id = $1 LIMIT 1`,
          [caller.id]
        );
        if (!row || !verifyPassword(String(current_password), row.password_hash)) {
          return res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        }
        sets.push(`password_hash = $${idx++}`);
        params.push(hashPassword(String(new_password)));
      }

      if (sets.length === 0) {
        return res.status(400).json({ error: 'Tidak ada perubahan yang dikirim.' });
      }

      params.push(caller.id);
      const updated = await queryOne<AuthProfile>(
        `UPDATE public.profiles
         SET ${sets.join(', ')}, updated_at = now()
         WHERE id = $${idx}
         RETURNING id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at`,
        params
      );

      return res.status(200).json({ profile: updated });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui profil.' });
    }
  }

  return res.status(404).json({ error: 'Endpoint auth tidak ditemukan.' });
}
