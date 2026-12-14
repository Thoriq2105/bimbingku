import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStudentIdForUser, isHomeroomOfStudent, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res);
      if (!caller) return;

      const { preview_code, page = '1', pageSize = '10', search = '', status = '' } = req.query;

      if (preview_code === '1') {
        const row = await queryOne<{ code: string }>(`SELECT public.preview_next_code('PLG') AS code`);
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
        conditions.push(`v.student_id = $${idx++}`);
        params.push(studentId);
      }

      if (typeof search === 'string' && search.trim()) {
        conditions.push(`(v.description ILIKE $${idx} OR v.code ILIKE $${idx})`);
        params.push(`%${search.trim()}%`);
        idx++;
      }
      if (typeof status === 'string' && status) {
        conditions.push(`v.verification_status = $${idx++}`);
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM public.violations v
         JOIN public.students s ON s.id = v.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}`,
        params
      );

      const rows = await query(
        `SELECT v.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
          json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category,
          json_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role) AS recorder
         FROM public.violations v
         JOIN public.students s ON s.id = v.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
         LEFT JOIN public.profiles p ON p.id = v.recorded_by
         ${whereSql}
         ORDER BY v.incident_date DESC, v.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return res.status(200).json({ rows, count: Number(countRow?.total || 0) });
    }

    if (req.method === 'POST') {
      const caller = await requireAuth(req, res, ['guru_bk', 'wali_kelas', 'admin']);
      if (!caller) return;

      const b = req.body || {};
      if (!b.student_id || !b.category_id || !b.description) {
        return res.status(400).json({ error: 'Siswa, kategori pelanggaran, dan deskripsi wajib diisi.' });
      }

      if (caller.role === 'wali_kelas') {
        const ok = await isHomeroomOfStudent(caller.id, b.student_id);
        if (!ok) {
          return res.status(403).json({ error: 'Wali Kelas hanya dapat mencatat pelanggaran siswa kelas binaannya.' });
        }
      }

      const isAutoVerified = caller.role === 'guru_bk' && Boolean(b.verify_immediately);
      await query(
        `INSERT INTO public.violations
          (student_id, category_id, recorded_by, incident_date, description, verification_status, verified_by, verified_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          b.student_id,
          b.category_id,
          caller.id,
          b.incident_date || new Date().toISOString().slice(0, 10),
          String(b.description).trim(),
          isAutoVerified ? 'terverifikasi' : 'menunggu',
          isAutoVerified ? caller.id : null,
          isAutoVerified ? new Date().toISOString() : null,
        ]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const caller = await requireAuth(req, res, ['guru_bk']);
      if (!caller) return;

      const b = req.body || {};
      if (!b.id || !b.verification_status) {
        return res.status(400).json({ error: 'ID dan status verifikasi wajib diisi.' });
      }

      await query(
        `UPDATE public.violations
         SET verification_status = $1, verified_by = $2, verified_at = now(), verification_notes = $3
         WHERE id = $4`,
        [b.verification_status, caller.id, String(b.verification_notes || '').trim(), b.id]
      );
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const caller = await requireAuth(req, res, ['guru_bk', 'admin']);
      if (!caller) return;

      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID pelanggaran wajib disertakan.' });
      await query(`DELETE FROM public.violations WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pelanggaran.' });
  }
}
