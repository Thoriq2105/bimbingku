import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStudentIdForUser, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const { type, preview_code, page = '1', pageSize = '10', search = '', service_type = '' } = req.query;

    // Shared records tab: readable by guru_bk (all) and siswa (own approved only)
    if (type === 'shared') {
      if (req.method === 'GET') {
        const caller = await requireAuth(req, res, ['guru_bk', 'siswa']);
        if (!caller) return;

        if (caller.role === 'siswa') {
          const studentId = await getStudentIdForUser(caller.id);
          if (!studentId) return res.status(200).json({ rows: [] });
          const rows = await query(
            `SELECT sr.*, json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
             FROM public.student_shared_records sr
             LEFT JOIN public.profiles p ON p.id = sr.counselor_id
             WHERE sr.student_id = $1 AND sr.is_approved = true
             ORDER BY sr.record_date DESC`,
            [studentId]
          );
          return res.status(200).json({ rows });
        }

        const rows = await query(
          `SELECT sr.*,
            json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
              'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
            json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
           FROM public.student_shared_records sr
           JOIN public.students s ON s.id = sr.student_id
           LEFT JOIN public.classes c ON c.id = s.class_id
           LEFT JOIN public.profiles p ON p.id = sr.counselor_id
           ORDER BY sr.record_date DESC`
        );
        return res.status(200).json({ rows });
      }

      const caller = await requireAuth(req, res, ['guru_bk']);
      if (!caller) return;

      if (req.method === 'POST') {
        const b = req.body || {};
        if (!b.student_id || !b.title || !b.shared_summary) {
          return res.status(400).json({ error: 'Siswa, judul, dan ringkasan wajib diisi.' });
        }
        await query(
          `INSERT INTO public.student_shared_records
            (student_id, counselor_id, source_type, record_date, title, shared_summary, is_approved)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            b.student_id,
            caller.id,
            b.source_type || 'perkembangan',
            b.record_date || new Date().toISOString().slice(0, 10),
            String(b.title).trim(),
            String(b.shared_summary).trim(),
            b.is_approved !== false,
          ]
        );
        return res.status(201).json({ success: true });
      }

      if (req.method === 'DELETE') {
        const id = (req.query.id as string) || req.body?.id;
        if (!id) return res.status(400).json({ error: 'ID wajib disertakan.' });
        await query(`DELETE FROM public.student_shared_records WHERE id = $1`, [id]);
        return res.status(200).json({ success: true });
      }
    }

    // CONFIDENTIAL COUNSELING SESSIONS: STRICTLY GURU BK ONLY!
    const caller = await requireAuth(req, res, ['guru_bk']);
    if (!caller) return;

    if (req.method === 'GET') {
      if (preview_code === '1') {
        const row = await queryOne<{ code: string }>(`SELECT public.preview_next_code('KSL') AS code`);
        return res.status(200).json({ code: row?.code || '' });
      }

      const pageNum = Math.max(1, Number(page) || 1);
      const limit = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const offset = (pageNum - 1) * limit;

      const conditions: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (typeof search === 'string' && search.trim()) {
        conditions.push(`(cs.topic ILIKE $${idx} OR cs.code ILIKE $${idx})`);
        params.push(`%${search.trim()}%`);
        idx++;
      }
      if (typeof service_type === 'string' && service_type) {
        conditions.push(`cs.service_type = $${idx++}`);
        params.push(service_type);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM public.counseling_sessions cs ${whereSql}`,
        params
      );

      const rows = await query(
        `SELECT cs.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
          json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
         FROM public.counseling_sessions cs
         JOIN public.students s ON s.id = cs.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         LEFT JOIN public.profiles p ON p.id = cs.counselor_id
         ${whereSql}
         ORDER BY cs.session_date DESC, cs.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return res.status(200).json({ rows, count: Number(countRow?.total || 0) });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      if (!b.student_id || !b.topic || !b.confidential_notes || !b.counseling_result) {
        return res.status(400).json({ error: 'Siswa, topik, catatan rahasia, dan hasil wajib diisi.' });
      }
      await query(
        `INSERT INTO public.counseling_sessions
          (student_id, counselor_id, session_date, service_type, topic, confidential_notes, counseling_result, accompaniment_plan)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          b.student_id,
          caller.id,
          b.session_date || new Date().toISOString().slice(0, 10),
          b.service_type || 'Konseling Individu',
          String(b.topic).trim(),
          String(b.confidential_notes).trim(),
          String(b.counseling_result).trim(),
          String(b.accompaniment_plan || '').trim(),
        ]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      if (!b.id) return res.status(400).json({ error: 'ID catatan wajib disertakan.' });
      await query(
        `UPDATE public.counseling_sessions
         SET student_id=$1, session_date=$2, service_type=$3, topic=$4,
             confidential_notes=$5, counseling_result=$6, accompaniment_plan=$7
         WHERE id=$8`,
        [
          b.student_id,
          b.session_date,
          b.service_type,
          String(b.topic).trim(),
          String(b.confidential_notes).trim(),
          String(b.counseling_result).trim(),
          String(b.accompaniment_plan || '').trim(),
          b.id,
        ]
      );
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID catatan wajib disertakan.' });
      await query(`DELETE FROM public.counseling_sessions WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses catatan konseling.' });
  }
}
