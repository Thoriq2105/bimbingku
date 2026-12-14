import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  try {
    const caller = await requireAuth(req, res, ['admin', 'guru_bk', 'kepala_sekolah']);
    if (!caller) return;

    const { type = 'consultations', class_id = '', student_id = '', start_date = '', end_date = '' } = req.query;

    const buildStudentScope = (alias: string, startIdx: number) => {
      const conds: string[] = [];
      const params: unknown[] = [];
      let idx = startIdx;

      if (typeof student_id === 'string' && student_id) {
        conds.push(`${alias}.student_id = $${idx++}`);
        params.push(student_id);
      } else if (typeof class_id === 'string' && class_id) {
        conds.push(`s.class_id = $${idx++}`);
        params.push(class_id);
      }
      return { conds, params, nextIdx: idx };
    };

    if (type === 'consultations') {
      const scope = buildStudentScope('cr', 1);
      const conds = [...scope.conds];
      const params = [...scope.params];
      let idx = scope.nextIdx;

      if (typeof start_date === 'string' && start_date) {
        conds.push(`cr.preferred_date >= $${idx++}`);
        params.push(start_date);
      }
      if (typeof end_date === 'string' && end_date) {
        conds.push(`cr.preferred_date <= $${idx++}`);
        params.push(end_date);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const rows = await query(
        `SELECT cr.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
         FROM public.consultation_requests cr
         JOIN public.students s ON s.id = cr.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}
         ORDER BY cr.preferred_date DESC`,
        params
      );
      return res.status(200).json({ rows });
    }

    if (type === 'coaching') {
      const scope = buildStudentScope('cr', 1);
      const conds = [...scope.conds];
      const params = [...scope.params];
      let idx = scope.nextIdx;

      if (typeof start_date === 'string' && start_date) {
        conds.push(`cr.coaching_date >= $${idx++}`);
        params.push(start_date);
      }
      if (typeof end_date === 'string' && end_date) {
        conds.push(`cr.coaching_date <= $${idx++}`);
        params.push(end_date);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const rows = await query(
        `SELECT cr.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
         FROM public.coaching_records cr
         JOIN public.students s ON s.id = cr.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}
         ORDER BY cr.coaching_date DESC`,
        params
      );
      return res.status(200).json({ rows });
    }

    if (type === 'violations') {
      const scope = buildStudentScope('v', 1);
      const conds = [...scope.conds];
      const params = [...scope.params];
      let idx = scope.nextIdx;

      if (typeof start_date === 'string' && start_date) {
        conds.push(`v.incident_date >= $${idx++}`);
        params.push(start_date);
      }
      if (typeof end_date === 'string' && end_date) {
        conds.push(`v.incident_date <= $${idx++}`);
        params.push(end_date);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const rows = await query(
        `SELECT v.*,
          json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
         FROM public.violations v
         LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
         JOIN public.students s ON s.id = v.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         ${whereSql}
         ORDER BY v.incident_date DESC`,
        params
      );
      return res.status(200).json({ rows });
    }

    // Activity summary
    const [stuCount, consultRows, coachRows, violRows, sessionCounts] = await Promise.all([
      queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.students WHERE status = 'aktif'`),
      query<{ status: string }>(
        `SELECT cr.status FROM public.consultation_requests cr
         JOIN public.students s ON s.id = cr.student_id
         WHERE ($1 = '' OR cr.student_id::text = $1)
           AND ($2 = '' OR s.class_id::text = $2)
           AND ($3 = '' OR cr.preferred_date >= $3::date)
           AND ($4 = '' OR cr.preferred_date <= $4::date)`,
        [student_id || '', class_id || '', start_date || '', end_date || '']
      ),
      query<{ status: string }>(
        `SELECT cr.status FROM public.coaching_records cr
         JOIN public.students s ON s.id = cr.student_id
         WHERE ($1 = '' OR cr.student_id::text = $1)
           AND ($2 = '' OR s.class_id::text = $2)
           AND ($3 = '' OR cr.coaching_date >= $3::date)
           AND ($4 = '' OR cr.coaching_date <= $4::date)`,
        [student_id || '', class_id || '', start_date || '', end_date || '']
      ),
      query<{ verification_status: string }>(
        `SELECT v.verification_status FROM public.violations v
         JOIN public.students s ON s.id = v.student_id
         WHERE ($1 = '' OR v.student_id::text = $1)
           AND ($2 = '' OR s.class_id::text = $2)
           AND ($3 = '' OR v.incident_date >= $3::date)
           AND ($4 = '' OR v.incident_date <= $4::date)`,
        [student_id || '', class_id || '', start_date || '', end_date || '']
      ),
      caller.role === 'guru_bk'
        ? query<{ label: string; count: string }>(
            `SELECT cs.service_type AS label, COUNT(*)::text AS count
             FROM public.counseling_sessions cs
             JOIN public.students s ON s.id = cs.student_id
             WHERE ($1 = '' OR cs.student_id::text = $1)
               AND ($2 = '' OR s.class_id::text = $2)
               AND ($3 = '' OR cs.session_date >= $3::date)
               AND ($4 = '' OR cs.session_date <= $4::date)
             GROUP BY cs.service_type
             ORDER BY COUNT(*) DESC`,
            [student_id || '', class_id || '', start_date || '', end_date || '']
          )
        : Promise.resolve([]),
    ]);

    return res.status(200).json({
      summary: {
        totalStudents: Number(stuCount?.total || 0),
        totalConsultations: consultRows.length,
        approvedConsultations: consultRows.filter((c) => ['disetujui', 'selesai'].includes(c.status)).length,
        totalCoaching: coachRows.length,
        completedCoaching: coachRows.filter((c) => c.status === 'selesai').length,
        totalViolations: violRows.length,
        verifiedViolations: violRows.filter((v) => v.verification_status === 'terverifikasi').length,
        serviceCounts: sessionCounts.map((s) => ({ label: s.label, count: Number(s.count) })),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat data laporan.' });
  }
}
