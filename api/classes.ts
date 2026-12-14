import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { query } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      let where = '';
      const params: unknown[] = [];

      if (caller.role === 'wali_kelas') {
        where = 'WHERE c.homeroom_teacher_id = $1';
        params.push(caller.id);
      } else if (caller.role === 'siswa') {
        where = 'WHERE c.id = (SELECT class_id FROM public.students WHERE user_id = $1 LIMIT 1)';
        params.push(caller.id);
      }

      const classes = await query(
        `SELECT c.*,
          json_build_object('id', ay.id, 'name', ay.name, 'semester', ay.semester, 'start_date', ay.start_date, 'end_date', ay.end_date, 'is_active', ay.is_active) AS academic_year,
          CASE WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'nip_nis', p.nip_nis) ELSE NULL END AS homeroom_teacher
         FROM public.classes c
         LEFT JOIN public.academic_years ay ON ay.id = c.academic_year_id
         LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
         ${where}
         ORDER BY c.name ASC`,
        params
      );

      const homeroomTeachers = ['admin', 'guru_bk'].includes(caller.role)
        ? await query(
            `SELECT id, full_name, email, nip_nis FROM public.profiles WHERE role = 'wali_kelas' AND is_active = true ORDER BY full_name ASC`
          )
        : [];

      return res.status(200).json({ classes, homeroomTeachers });
    }

    const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
    if (!caller) return;

    if (req.method === 'POST') {
      const { name, grade_level, academic_year_id, homeroom_teacher_id } = req.body || {};
      if (!name || !academic_year_id) {
        return res.status(400).json({ error: 'Nama kelas dan tahun ajaran wajib diisi.' });
      }
      await query(
        `INSERT INTO public.classes (name, grade_level, academic_year_id, homeroom_teacher_id)
         VALUES ($1, $2, $3, $4)`,
        [String(name).trim(), String(grade_level || 'X').trim(), academic_year_id, homeroom_teacher_id || null]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const { id, name, grade_level, academic_year_id, homeroom_teacher_id } = req.body || {};
      if (!id || !name || !academic_year_id) {
        return res.status(400).json({ error: 'Data kelas tidak lengkap.' });
      }
      await query(
        `UPDATE public.classes
         SET name = $1, grade_level = $2, academic_year_id = $3, homeroom_teacher_id = $4
         WHERE id = $5`,
        [String(name).trim(), String(grade_level || 'X').trim(), academic_year_id, homeroom_teacher_id || null, id]
      );
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID kelas wajib disertakan.' });
      await query(`DELETE FROM public.classes WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses data kelas.' });
  }
}
