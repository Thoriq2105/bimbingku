import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setAuthCookie, signSessionToken, verifyPassword, type UserRole } from '../_lib/auth.js';
import { queryOne } from '../_lib/db.js';

interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  nip_nis: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await queryOne<ProfileRow>(
      `SELECT * FROM public.profiles WHERE LOWER(email) = $1 LIMIT 1`,
      [normalizedEmail]
    );

    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Administrator.' });
    }

    const token = await signSessionToken({ id: user.id, role: user.role });
    setAuthCookie(res, token);

    const { password_hash: _ignored, ...safeProfile } = user;
    return res.status(200).json({ profile: safeProfile });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Terjadi kesalahan saat login.',
    });
  }
}
