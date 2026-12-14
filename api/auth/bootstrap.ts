import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hashPassword, setAuthCookie, signSessionToken, type AuthProfile } from '../_lib/auth.js';
import { queryOne } from '../_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  try {
    const countRow = await queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.profiles`);
    if (Number(countRow?.total || 0) > 0) {
      return res.status(403).json({ error: 'Akun Administrator sudah ada. Silakan masuk melalui halaman login.' });
    }

    const { full_name, email, password } = req.body || {};
    if (!full_name || !email || !password || String(password).length < 6) {
      return res.status(400).json({ error: 'Nama lengkap, email, dan kata sandi (min. 6 karakter) wajib diisi.' });
    }

    const passwordHash = hashPassword(String(password));
    const created = await queryOne<AuthProfile>(
      `INSERT INTO public.profiles (full_name, email, password_hash, role, nip_nis, is_active)
       VALUES ($1, $2, $3, 'admin', 'ADMIN-001', true)
       RETURNING id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at`,
      [String(full_name).trim(), String(email).trim().toLowerCase(), passwordHash]
    );

    if (!created) {
      return res.status(500).json({ error: 'Gagal membuat akun Administrator pertama.' });
    }

    const token = await signSessionToken({ id: created.id, role: 'admin' });
    setAuthCookie(res, token);

    return res.status(201).json({ profile: created });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Gagal melakukan setup admin awal.',
    });
  }
}
