import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { query } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      let where = '';
      if (caller.role === 'siswa') {
        where = `WHERE a.is_published = true AND a.target_role IN ('all', 'siswa')`;
      } else if (caller.role === 'wali_kelas' || caller.role === 'kepala_sekolah') {
        where = `WHERE a.is_published = true AND a.target_role IN ('all', 'guru')`;
      }

      const rows = await query(
        `SELECT a.*, json_build_object('id', p.id, 'full_name', p.full_name) AS author
         FROM public.school_announcements a
         LEFT JOIN public.profiles p ON p.id = a.created_by
         ${where}
         ORDER BY a.published_at DESC`
      );
      return res.status(200).json({ rows });
    }

    const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
    if (!caller) return;

    if (req.method === 'POST') {
      const { title, content, target_role = 'all', is_published = true } = req.body || {};
      if (!title || !content) {
        return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      }
      await query(
        `INSERT INTO public.school_announcements (title, content, target_role, is_published, created_by, published_at)
         VALUES ($1,$2,$3,$4,$5,now())`,
        [String(title).trim(), String(content).trim(), target_role, Boolean(is_published), caller.id]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID pengumuman wajib disertakan.' });
      await query(`DELETE FROM public.school_announcements WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pengumuman.' });
  }
}
