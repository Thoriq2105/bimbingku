import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isHomeroomOfStudent, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res, ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah']);
      if (!caller) return;

      const { id, mode, page = '1', pageSize = '10', search = '', class_id = '', status = '' } = req.query;

      // Student detail & history
      if (typeof id === 'string' && id) {
        if (caller.role === 'wali_kelas') {
          const allowed = await isHomeroomOfStudent(caller.id, id);
          if (!allowed) return res.status(403).json({ error: 'Siswa bukan anggota kelas binaan Anda.' });
        }

        const [coaching, violations, counseling] = await Promise.all([
          query(
            `SELECT * FROM public.coaching_records WHERE student_id = $1 ORDER BY coaching_date DESC`,
            [id]
          ),
          query(
            `SELECT v.*, json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category
             FROM public.violations v
             LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
             WHERE v.student_id = $1 ORDER BY v.incident_date DESC`,
            [id]
          ),
          caller.role === 'guru_bk'
            ? query(
                `SELECT * FROM public.counseling_sessions WHERE student_id = $1 ORDER BY session_date DESC`,
                [id]
              )
            : Promise.resolve([]),
        ]);

        return res.status(200).json({ counseling, coaching, violations });
      }

      // Lightweight select list for dropdowns
      if (mode === 'select') {
        const where = caller.role === 'wali_kelas' ? 'AND c.homeroom_teacher_id = $1' : '';
        const params = caller.role === 'wali_kelas' ? [caller.id] : [];
        const rows = await query(
          `SELECT s.id, s.nis, s.full_name, s.class_id, s.user_id,
            json_build_object('id', c.id, 'name', c.name) AS class_info
           FROM public.students s
           LEFT JOIN public.classes c ON c.id = s.class_id
           WHERE s.status = 'aktif' ${where}
           ORDER BY s.full_name ASC`,
          params
        );
        return res.status(200).json({ rows });
      }

      // Admin unlinked list
      if (mode === 'all_minimal') {
        const rows = await query(
          `SELECT id, nis, full_name, user_id, class_id FROM public.students ORDER BY full_name ASC`
        );
        return res.status(200).json({ rows });
      }

      // Server-side search, filter & pagination
      const pageNum = Math.max(1, Number(page) || 1);
      const limit = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const offset = (pageNum - 1) * limit;

      const conditions: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (caller.role === 'wali_kelas') {
        conditions.push(`c.homeroom_teacher_id = $${idx++}`);
        params.push(caller.id);
      }
      if (typeof search === 'string' && search.trim()) {
        conditions.push(`(s.full_name ILIKE $${idx} OR s.nis ILIKE $${idx} OR s.nisn ILIKE $${idx})`);
        params.push(`%${search.trim()}%`);
        idx++;
      }
      if (typeof class_id === 'string' && class_id) {
        conditions.push(`s.class_id = $${idx++}`);
        params.push(class_id);
      }
      if (typeof status === 'string' && status) {
        conditions.push(`s.status = $${idx++}`);
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const countRow = await queryOne<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM public.students s
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}`,
        params
      );

      const rows = await query(
        `SELECT s.*,
          json_build_object('id', c.id, 'name', c.name, 'grade_level', c.grade_level, 'homeroom_teacher_id', c.homeroom_teacher_id) AS class_info
         FROM public.students s
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}
         ORDER BY s.full_name ASC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return res.status(200).json({ rows, count: Number(countRow?.total || 0) });
    }

    const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
    if (!caller) return;

    if (req.method === 'POST') {
      const b = req.body || {};
      if (!b.nis || !b.full_name || !b.class_id) {
        return res.status(400).json({ error: 'NIS, Nama Lengkap, dan Kelas wajib diisi.' });
      }
      await query(
        `INSERT INTO public.students
          (nis, nisn, full_name, gender, class_id, birth_place, birth_date, phone, address, guardian_name, guardian_phone, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          String(b.nis).trim(),
          String(b.nisn || '').trim(),
          String(b.full_name).trim(),
          b.gender === 'P' ? 'P' : 'L',
          b.class_id,
          String(b.birth_place || '').trim(),
          b.birth_date || null,
          String(b.phone || '').trim(),
          String(b.address || '').trim(),
          String(b.guardian_name || '').trim(),
          String(b.guardian_phone || '').trim(),
          b.status || 'aktif',
        ]
      );
      return res.status(201).json({ success: true });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      if (!b.id || !b.nis || !b.full_name || !b.class_id) {
        return res.status(400).json({ error: 'Data siswa tidak lengkap.' });
      }
      await query(
        `UPDATE public.students
         SET nis=$1, nisn=$2, full_name=$3, gender=$4, class_id=$5, birth_place=$6,
             birth_date=$7, phone=$8, address=$9, guardian_name=$10, guardian_phone=$11, status=$12
         WHERE id=$13`,
        [
          String(b.nis).trim(),
          String(b.nisn || '').trim(),
          String(b.full_name).trim(),
          b.gender === 'P' ? 'P' : 'L',
          b.class_id,
          String(b.birth_place || '').trim(),
          b.birth_date || null,
          String(b.phone || '').trim(),
          String(b.address || '').trim(),
          String(b.guardian_name || '').trim(),
          String(b.guardian_phone || '').trim(),
          b.status || 'aktif',
          b.id,
        ]
      );
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query.id as string) || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID siswa wajib disertakan.' });
      await query(`DELETE FROM public.students WHERE id = $1`, [id]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses data siswa.' });
  }
}
