import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      const [schoolSettings, academicYears, categories] = await Promise.all([
        queryOne(`SELECT * FROM public.school_settings LIMIT 1`),
        query(`SELECT * FROM public.academic_years ORDER BY start_date DESC`),
        query(`SELECT * FROM public.violation_categories ORDER BY name ASC`),
      ]);

      return res.status(200).json({ schoolSettings, academicYears, categories });
    }

    const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
    if (!caller) return;

    const { entity } = req.body || {};

    if (req.method === 'PATCH' && entity === 'school_settings') {
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'Hanya Administrator yang dapat mengubah identitas sekolah.' });
      }
      const {
        id,
        school_name,
        npsn,
        address,
        phone,
        email,
        principal_name,
        principal_nip,
        logo_url,
        violation_period_type,
        violation_period_start,
        violation_period_end,
        violation_threshold,
      } = req.body;

      await query(
        `UPDATE public.school_settings
         SET school_name = $1, npsn = $2, address = $3, phone = $4, email = $5,
             principal_name = $6, principal_nip = $7, logo_url = $8,
             violation_period_type = $9, violation_period_start = $10, violation_period_end = $11,
             violation_threshold = $12, updated_at = now()
         WHERE id = $13`,
        [
          String(school_name || '').trim(),
          String(npsn || '').trim(),
          String(address || '').trim(),
          String(phone || '').trim(),
          String(email || '').trim(),
          String(principal_name || '').trim(),
          String(principal_nip || '').trim(),
          String(logo_url || '').trim(),
          violation_period_type || 'semester',
          violation_period_start || null,
          violation_period_end || null,
          Number(violation_threshold) || 3,
          id || '00000000-0000-0000-0000-000000000001',
        ]
      );
      return res.status(200).json({ success: true });
    }

    if (entity === 'academic_year') {
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'Hanya Administrator yang dapat mengelola tahun ajaran.' });
      }
      if (req.method === 'POST') {
        const { name, semester, start_date, end_date, is_active } = req.body;
        await query(
          `INSERT INTO public.academic_years (name, semester, start_date, end_date, is_active)
           VALUES ($1, $2, $3, $4, $5)`,
          [String(name).trim(), semester, start_date, end_date, Boolean(is_active)]
        );
        return res.status(201).json({ success: true });
      }
      if (req.method === 'PATCH') {
        const { id } = req.body;
        await query(`UPDATE public.academic_years SET is_active = true WHERE id = $1`, [id]);
        return res.status(200).json({ success: true });
      }
    }

    if (entity === 'violation_category') {
      if (req.method === 'POST') {
        const { name, severity, description } = req.body;
        await query(
          `INSERT INTO public.violation_categories (name, severity, description)
           VALUES ($1, $2, $3)`,
          [String(name).trim(), severity || 'ringan', String(description || '').trim()]
        );
        return res.status(201).json({ success: true });
      }
      if (req.method === 'PATCH') {
        const { id, is_active } = req.body;
        await query(`UPDATE public.violation_categories SET is_active = $1 WHERE id = $2`, [
          Boolean(is_active),
          id,
        ]);
        return res.status(200).json({ success: true });
      }
    }

    return res.status(400).json({ error: 'Permintaan tidak valid.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pengaturan.' });
  }
}
