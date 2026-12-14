import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStudentIdForUser, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      const { preview_code, page = '1', pageSize = '10', search = '', status = '' } = req.query;

      if (preview_code === '1') {
        const row = await queryOne<{ code: string }>(`SELECT public.preview_next_code('PMB') AS code`);
        return res.status(200).json({ code: row?.code || '' });
      }

      const pageNum = Math.max(1, Number(page) || 1);
      const limit = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const offset = (pageNum - 1) * limit;

      const conditions: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (caller.role === 'wali_kelas') {
        conditions.push(`c.homeroom_teacher_id = $${idx++}`);
        params.push(caller.id);
      } else if (caller.role === 'siswa') {
        const studentId = await getStudentIdForUser(caller.id);
        if (!studentId) return res.status(200).json({ rows: [], count: 0 });
        conditions.push(`cr.student_id = $${idx++} AND cr.is_shared_with_student = true`);
        params.push(studentId);
      }

      if (typeof search === 'string' && search.trim()) {
        conditions.push(`(cr.title ILIKE $${idx} OR cr.code ILIKE $${idx})`);
        params.push(`%${search.trim()}%`);
        idx++;
      }
      if (typeof status === 'string' && status) {
        conditions.push(`cr.status = $${idx++}`);
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM public.coaching_records cr
         JOIN public.students s ON s.id = cr.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}`,
        params
      );

      const rows = await query(
        `SELECT cr.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
          json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
         FROM public.coaching_records cr
         JOIN public.students s ON s.id = cr.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         LEFT JOIN public.profiles p ON p.id = cr.counselor_id
         ${whereSql}
         ORDER BY cr.coaching_date DESC, cr.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return res.status(200).json({ rows, count: Number(countRow?.total || 0) });
    }

    const caller = await requireAuth(req, res, ['guru_bk']);
    if (!caller) return;

    if (req.method === 'POST') {
      const b = req.body || {};
      if (!b.student_id || !b.title || !b.action_taken || !b.follow_up_plan) {
        return res.status(400).json({ error: 'Siswa, judul, tindakan, dan rencana tindak lanjut wajib diisi.' });
      }
      await query(
        `INSERT INTO public.coaching_records
          (student_id, counselor_id, coaching_date, title, action_taken, follow_up_plan, evaluation_date, status, evaluation_notes, is_shared_with_student)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          b.student_id,
          caller.id,
          b.coaching_date || new Date().toISOString().slice(0, 10),
          String(b.title).trim(),
          String(b.action_taken).trim(),
          String(b.follow_up_plan).trim(),
          b.evaluation_date || null,
          b.status || 'direncanakan',
          String(b.evaluation_notes || '').trim(),
          Boolean(b.is_shared_with_student),
        ]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      if (!b.id) return res.status(400).json({ error: 'ID pembinaan wajib disertakan.' });
      await query(
        `UPDATE public.coaching_records
         SET student_id=$1, coaching_date=$2, title=$3, action_taken=$4, follow_up_plan=$5,
             evaluation_date=$6, status=$7, evaluation_notes=$8, is_shared_with_student=$9
         WHERE id=$10`,
        [
          b.student_id,
          b.coaching_date,
          String(b.title).trim(),
          String(b.action_taken).trim(),
          String(b.follow_up_plan).trim(),
          b.evaluation_date || null,
          b.status,
          String(b.evaluation_notes || '').trim(),
          Boolean(b.is_shared_with_student),
          b.id,
        ]
      );
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID pembinaan wajib disertakan.' });
      await query(`DELETE FROM public.coaching_records WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pembinaan.' });
  }
}
