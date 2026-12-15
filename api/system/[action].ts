import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from '../_lib/auth.js';
import { isDatabaseConfigured, query, queryOne } from '../_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || '');

  if (action === 'health') {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ ok: false, configured: false, error: 'DATABASE_URL belum dikonfigurasi.' });
    }
    try {
      await queryOne('SELECT 1 AS ok');
      return res.status(200).json({ ok: true, configured: true, database: 'Neon PostgreSQL', timestamp: new Date().toISOString() });
    } catch (err) {
      return res.status(500).json({ ok: false, configured: true, error: err instanceof Error ? err.message : 'Koneksi gagal.' });
    }
  }

  if (action === 'school') {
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
        if (caller.role !== 'admin') return res.status(403).json({ error: 'Hanya Administrator.' });
        const b = req.body;
        await query(
          `UPDATE public.school_settings
           SET school_name=$1, npsn=$2, address=$3, phone=$4, email=$5,
               principal_name=$6, principal_nip=$7, logo_url=$8, login_banner_url=$9,
               violation_period_type=$10, violation_period_start=$11, violation_period_end=$12,
               violation_threshold=$13, updated_at=now()
           WHERE id=$14`,
          [
            String(b.school_name || '').trim(),
            String(b.npsn || '').trim(),
            String(b.address || '').trim(),
            String(b.phone || '').trim(),
            String(b.email || '').trim(),
            String(b.principal_name || '').trim(),
            String(b.principal_nip || '').trim(),
            String(b.logo_url || '').trim(),
            String(b.login_banner_url || '').trim(),
            b.violation_period_type || 'semester',
            b.violation_period_start || null,
            b.violation_period_end || null,
            Number(b.violation_threshold) || 3,
            b.id || '00000000-0000-0000-0000-000000000001',
          ]
        );
        return res.status(200).json({ success: true });
      }

      if (entity === 'academic_year') {
        if (caller.role !== 'admin') return res.status(403).json({ error: 'Hanya Administrator.' });
        if (req.method === 'POST') {
          const { name, semester, start_date, end_date, is_active } = req.body;
          await query(
            `INSERT INTO public.academic_years (name, semester, start_date, end_date, is_active) VALUES ($1,$2,$3,$4,$5)`,
            [String(name).trim(), semester, start_date, end_date, Boolean(is_active)]
          );
          return res.status(201).json({ success: true });
        }
        if (req.method === 'PATCH') {
          await query(`UPDATE public.academic_years SET is_active = true WHERE id = $1`, [req.body.id]);
          return res.status(200).json({ success: true });
        }
      }

      if (entity === 'violation_category') {
        if (req.method === 'POST') {
          const { name, severity, description } = req.body;
          await query(`INSERT INTO public.violation_categories (name, severity, description) VALUES ($1,$2,$3)`, [
            String(name).trim(),
            severity || 'ringan',
            String(description || '').trim(),
          ]);
          return res.status(201).json({ success: true });
        }
        if (req.method === 'PATCH') {
          await query(`UPDATE public.violation_categories SET is_active = $1 WHERE id = $2`, [
            Boolean(req.body.is_active),
            req.body.id,
          ]);
          return res.status(200).json({ success: true });
        }
      }

      return res.status(400).json({ error: 'Permintaan tidak valid.' });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pengaturan.' });
    }
  }

  if (action === 'announcements') {
    try {
      if (req.method === 'GET') {
        const caller = await requireAuth(req, res);
        if (!caller) return;
        let where = '';
        if (caller.role === 'siswa') where = `WHERE a.is_published = true AND a.target_role IN ('all', 'siswa')`;
        else if (caller.role === 'wali_kelas' || caller.role === 'kepala_sekolah') {
          where = `WHERE a.is_published = true AND a.target_role IN ('all', 'guru')`;
        }
        const rows = await query(
          `SELECT a.*, json_build_object('id', p.id, 'full_name', p.full_name) AS author
           FROM public.school_announcements a
           LEFT JOIN public.profiles p ON p.id = a.created_by ${where}
           ORDER BY a.published_at DESC`
        );
        return res.status(200).json({ rows });
      }

      const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
      if (!caller) return;
      if (req.method === 'POST') {
        const { title, content, target_role = 'all', is_published = true } = req.body || {};
        if (!title || !content) return res.status(400).json({ error: 'Judul dan isi wajib diisi.' });
        await query(
          `INSERT INTO public.school_announcements (title, content, target_role, is_published, created_by, published_at)
           VALUES ($1,$2,$3,$4,$5,now())`,
          [String(title).trim(), String(content).trim(), target_role, Boolean(is_published), caller.id]
        );
        return res.status(201).json({ success: true });
      }
      if (req.method === 'DELETE') {
        const id = (req.query.id as string) || req.body?.id;
        if (!id) return res.status(400).json({ error: 'ID wajib disertakan.' });
        await query(`DELETE FROM public.school_announcements WHERE id = $1`, [id]);
        return res.status(200).json({ success: true });
      }
      return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses pengumuman.' });
    }
  }

  if (action === 'reports') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    try {
      const caller = await requireAuth(req, res, ['admin', 'guru_bk', 'kepala_sekolah']);
      if (!caller) return;
      const { type = 'consultations', class_id = '', student_id = '', start_date = '', end_date = '' } = req.query;

      const buildScope = (alias: string) => {
        const conds: string[] = [];
        const params: unknown[] = [];
        let idx = 1;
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
        const scope = buildScope('cr');
        let idx = scope.nextIdx;
        if (typeof start_date === 'string' && start_date) { scope.conds.push(`cr.preferred_date >= $${idx++}`); scope.params.push(start_date); }
        if (typeof end_date === 'string' && end_date) { scope.conds.push(`cr.preferred_date <= $${idx++}`); scope.params.push(end_date); }
        const whereSql = scope.conds.length ? `WHERE ${scope.conds.join(' AND ')}` : '';
        const rows = await query(
          `SELECT cr.*, json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id, 'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.consultation_requests cr JOIN public.students s ON s.id = cr.student_id LEFT JOIN public.classes c ON c.id = s.class_id
           ${whereSql} ORDER BY cr.preferred_date DESC`,
          scope.params
        );
        return res.status(200).json({ rows });
      }

      if (type === 'coaching') {
        const scope = buildScope('cr');
        let idx = scope.nextIdx;
        if (typeof start_date === 'string' && start_date) { scope.conds.push(`cr.coaching_date >= $${idx++}`); scope.params.push(start_date); }
        if (typeof end_date === 'string' && end_date) { scope.conds.push(`cr.coaching_date <= $${idx++}`); scope.params.push(end_date); }
        const whereSql = scope.conds.length ? `WHERE ${scope.conds.join(' AND ')}` : '';
        const rows = await query(
          `SELECT cr.*, json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id, 'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.coaching_records cr JOIN public.students s ON s.id = cr.student_id LEFT JOIN public.classes c ON c.id = s.class_id
           ${whereSql} ORDER BY cr.coaching_date DESC`,
          scope.params
        );
        return res.status(200).json({ rows });
      }

      if (type === 'violations') {
        const scope = buildScope('v');
        let idx = scope.nextIdx;
        if (typeof start_date === 'string' && start_date) { scope.conds.push(`v.incident_date >= $${idx++}`); scope.params.push(start_date); }
        if (typeof end_date === 'string' && end_date) { scope.conds.push(`v.incident_date <= $${idx++}`); scope.params.push(end_date); }
        const whereSql = scope.conds.length ? `WHERE ${scope.conds.join(' AND ')}` : '';
        const rows = await query(
          `SELECT v.*, json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category,
            json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name, 'class_id', s.class_id, 'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.violations v LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
           JOIN public.students s ON s.id = v.student_id LEFT JOIN public.classes c ON c.id = s.class_id
           ${whereSql} ORDER BY v.incident_date DESC`,
          scope.params
        );
        return res.status(200).json({ rows });
      }

      const [stuCount, consultRows, coachRows, violRows, sessionCounts] = await Promise.all([
        queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.students WHERE status = 'aktif'`),
        query<{ status: string }>(
          `SELECT cr.status FROM public.consultation_requests cr JOIN public.students s ON s.id = cr.student_id
           WHERE ($1 = '' OR cr.student_id::text = $1) AND ($2 = '' OR s.class_id::text = $2)
             AND ($3 = '' OR cr.preferred_date >= $3::date) AND ($4 = '' OR cr.preferred_date <= $4::date)`,
          [student_id || '', class_id || '', start_date || '', end_date || '']
        ),
        query<{ status: string }>(
          `SELECT cr.status FROM public.coaching_records cr JOIN public.students s ON s.id = cr.student_id
           WHERE ($1 = '' OR cr.student_id::text = $1) AND ($2 = '' OR s.class_id::text = $2)
             AND ($3 = '' OR cr.coaching_date >= $3::date) AND ($4 = '' OR cr.coaching_date <= $4::date)`,
          [student_id || '', class_id || '', start_date || '', end_date || '']
        ),
        query<{ verification_status: string }>(
          `SELECT v.verification_status FROM public.violations v JOIN public.students s ON s.id = v.student_id
           WHERE ($1 = '' OR v.student_id::text = $1) AND ($2 = '' OR s.class_id::text = $2)
             AND ($3 = '' OR v.incident_date >= $3::date) AND ($4 = '' OR v.incident_date <= $4::date)`,
          [student_id || '', class_id || '', start_date || '', end_date || '']
        ),
        caller.role === 'guru_bk'
          ? query<{ label: string; count: string }>(
              `SELECT cs.service_type AS label, COUNT(*)::text AS count
               FROM public.counseling_sessions cs JOIN public.students s ON s.id = cs.student_id
               WHERE ($1 = '' OR cs.student_id::text = $1) AND ($2 = '' OR s.class_id::text = $2)
                 AND ($3 = '' OR cs.session_date >= $3::date) AND ($4 = '' OR cs.session_date <= $4::date)
               GROUP BY cs.service_type ORDER BY COUNT(*) DESC`,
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
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat laporan.' });
    }
  }

  return res.status(404).json({ error: 'Endpoint sistem tidak ditemukan.' });
}
