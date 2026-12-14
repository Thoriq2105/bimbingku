import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hashPassword, requireAuth, type UserRole } from '../_lib/auth.js';
import { query, queryOne } from '../_lib/db.js';

const VALID_ROLES: UserRole[] = ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const caller = await requireAuth(req, res, ['admin']);
    if (!caller) return;

    if (req.method === 'GET') {
      const users = await query(
        `SELECT id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at
         FROM public.profiles
         ORDER BY full_name ASC`
      );
      return res.status(200).json({ users });
    }

    if (req.method === 'POST') {
      const { email, password, full_name, role, nip_nis, phone, student_id } = req.body || {};

      if (!email || !password || !full_name || !role) {
        return res.status(400).json({ error: 'Email, password, nama lengkap, dan peran wajib diisi.' });
      }
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password minimal 6 karakter.' });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const existing = await queryOne(`SELECT id FROM public.profiles WHERE LOWER(email) = $1`, [normalizedEmail]);
      if (existing) {
        return res.status(400).json({ error: 'Email tersebut sudah terdaftar.' });
      }

      const passwordHash = hashPassword(String(password));
      const created = await queryOne<{ id: string }>(
        `INSERT INTO public.profiles (email, password_hash, full_name, role, nip_nis, phone, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING id, full_name, email, role, nip_nis, phone, is_active, created_at`,
        [
          normalizedEmail,
          passwordHash,
          String(full_name).trim(),
          role,
          nip_nis ? String(nip_nis).trim() : null,
          phone ? String(phone).trim() : null,
        ]
      );

      if (created && role === 'siswa' && student_id) {
        await query(`UPDATE public.students SET user_id = $1 WHERE id = $2`, [created.id, student_id]);
      }

      return res.status(201).json({ user: created });
    }

    if (req.method === 'PATCH') {
      const { id, full_name, role, nip_nis, phone, is_active, new_password, student_id } = req.body || {};
      if (!id) return res.status(400).json({ error: 'ID pengguna wajib disertakan.' });
      if (id === caller.id && is_active === false) {
        return res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      }
      if (role && !VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      }

      const sets: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (full_name !== undefined) {
        sets.push(`full_name = $${idx++}`);
        params.push(String(full_name).trim());
      }
      if (role !== undefined) {
        sets.push(`role = $${idx++}`);
        params.push(role);
      }
      if (nip_nis !== undefined) {
        sets.push(`nip_nis = $${idx++}`);
        params.push(nip_nis ? String(nip_nis).trim() : null);
      }
      if (phone !== undefined) {
        sets.push(`phone = $${idx++}`);
        params.push(phone ? String(phone).trim() : null);
      }
      if (is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        params.push(Boolean(is_active));
      }
      if (new_password) {
        if (String(new_password).length < 6) {
          return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        }
        sets.push(`password_hash = $${idx++}`);
        params.push(hashPassword(String(new_password)));
      }

      if (sets.length > 0) {
        params.push(id);
        await query(`UPDATE public.profiles SET ${sets.join(', ')} WHERE id = $${idx}`, params);
      }

      if (role === 'siswa' && student_id !== undefined) {
        await query(`UPDATE public.students SET user_id = NULL WHERE user_id = $1`, [id]);
        if (student_id) {
          await query(`UPDATE public.students SET user_id = $1 WHERE id = $2`, [id, student_id]);
        }
      }

      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID pengguna wajib disertakan.' });
      if (id === caller.id) {
        return res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      }

      await query(`DELETE FROM public.profiles WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Terjadi kesalahan pada server.',
    });
  }
}
