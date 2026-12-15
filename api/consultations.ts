import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStudentIdForUser, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const caller = await requireAuth(req, res, ['guru_bk', 'siswa', 'kepala_sekolah', 'admin']);
    if (!caller) return;

    if (req.method === 'GET') {
      const { preview_code, page = '1', pageSize = '10', search = '', status = '' } = req.query;

      if (preview_code === '1') {
        const row = await queryOne<{ code: string }>(`SELECT public.preview_next_code('KNS') AS code`);
        return res.status(200).json({ code: row?.code || '' });
      }

      const pageNum = Math.max(1, Number(page) || 1);
      const limit = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const offset = (pageNum - 1) * limit;

      const conditions: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (caller.role === 'siswa') {
        const studentId = await getStudentIdForUser(caller.id);
        if (!studentId) return res.status(200).json({ rows: [], count: 0 });
        conditions.push(`cr.student_id = $${idx++}`);
        params.push(studentId);
      }

      if (typeof search === 'string' && search.trim()) {
        conditions.push(`(cr.reason ILIKE $${idx} OR cr.code ILIKE $${idx})`);
        params.push(`%${search.trim()}%`);
        idx++;
      }
      if (typeof status === 'string' && status) {
        conditions.push(`cr.status = $${idx++}`);
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM public.consultation_requests cr ${whereSql}`,
        params
      );

      const rows = await query(
        `SELECT cr.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
          CASE WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'full_name', p.full_name) ELSE NULL END AS counselor
         FROM public.consultation_requests cr
         JOIN public.students s ON s.id = cr.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         LEFT JOIN public.profiles p ON p.id = cr.counselor_id
         ${whereSql}
         ORDER BY cr.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return res.status(200).json({ rows, count: Number(countRow?.total || 0) });
    }

    if (req.method === 'POST') {
      if (!['guru_bk', 'siswa'].includes(caller.role)) {
        return res.status(403).json({ error: 'Peran Anda tidak diizinkan membuat pengajuan konsultasi.' });
      }
      const b = req.body || {};
      let targetStudentId = b.student_id;

      if (caller.role === 'siswa') {
        targetStudentId = await getStudentIdForUser(caller.id);
        if (!targetStudentId) {
          return res.status(400).json({ error: 'Akun Anda belum tertaut ke data siswa.' });
        }
      }

      if (!targetStudentId || !b.reason) {
        return res.status(400).json({ error: 'Siswa dan alasan konsultasi wajib diisi.' });
      }

      const isBk = caller.role === 'guru_bk';
      await query(
        `INSERT INTO public.consultation_requests
          (student_id, counselor_id, category, reason, preferred_date, preferred_time, scheduled_at, location, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          targetStudentId,
          isBk ? caller.id : null,
          b.category || 'Akademik',
          String(b.reason).trim(),
          b.preferred_date,
          b.preferred_time || '09:00',
          isBk ? `${b.preferred_date}T${b.preferred_time || '09:00'}:00+07:00` : null,
          String(b.location || 'Ruang BK').trim(),
          isBk ? 'disetujui' : 'diajukan',
          caller.id,
        ]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      if (!b.id) return res.status(400).json({ error: 'ID konsultasi wajib disertakan.' });

      if (caller.role === 'siswa') {
        const studentId = await getStudentIdForUser(caller.id);
        if (!studentId || b.status !== 'dibatalkan') {
          return res.status(403).json({ error: 'Siswa hanya dapat membatalkan pengajuan miliknya yang masih menunggu.' });
        }
        await query(
          `UPDATE public.consultation_requests
           SET status = 'dibatalkan'
           WHERE id = $1 AND student_id = $2 AND status = 'diajukan'`,
          [b.id, studentId]
        );
        return res.status(200).json({ success: true });
      }

      if (caller.role !== 'guru_bk') {
        return res.status(403).json({ error: 'Hanya Guru BK yang dapat memproses jadwal konsultasi.' });
      }

      await query(
        `UPDATE public.consultation_requests
         SET status = $1, counselor_id = $2, scheduled_at = $3, location = $4, counselor_response = $5
         WHERE id = $6`,
        [
          b.status,
          caller.id,
          b.scheduled_at || null,
          String(b.location || 'Ruang BK').trim(),
          String(b.counselor_response || '').trim(),
          b.id,
        ]
      );
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses konsultasi.' });
  }
}
