import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { getTodayWibDate, query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const caller = await requireAuth(req, res, ['admin', 'guru_bk', 'kepala_sekolah', 'wali_kelas']);
      if (!caller) return;

      const { status = '', summary } = req.query;
      const conditions: string[] = [];
      const params: unknown[] = [];
      let idx = 1;

      if (caller.role === 'wali_kelas') {
        conditions.push(`c.homeroom_teacher_id = $${idx++}`);
        params.push(caller.id);
      }

      if (summary === '1') {
        conditions.push(`vn.status IN ('baru', 'diverifikasi')`);
      } else if (typeof status === 'string' && status) {
        conditions.push(`vn.status = $${idx++}`);
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limitSql = summary === '1' ? 'LIMIT 4' : '';

      const rows = await query(
        `SELECT vn.*,
          json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
            'class_info', json_build_object('id', c.id, 'name', c.name)) AS student,
          CASE WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'full_name', p.full_name) ELSE NULL END AS verifier
         FROM public.violation_notifications vn
         JOIN public.students s ON s.id = vn.student_id
         LEFT JOIN public.classes c ON c.id = s.class_id
         LEFT JOIN public.profiles p ON p.id = vn.verified_by
         ${whereSql}
         ORDER BY vn.created_at DESC
         ${limitSql}`,
        params
      );

      let activeCount = rows.length;
      if (summary === '1') {
        const countWhere = caller.role === 'wali_kelas'
          ? `WHERE vn.status IN ('baru', 'diverifikasi') AND c.homeroom_teacher_id = $1`
          : `WHERE vn.status IN ('baru', 'diverifikasi')`;
        const countParams = caller.role === 'wali_kelas' ? [caller.id] : [];
        const cnt = await queryOne<{ total: string }>(
          `SELECT COUNT(*)::text AS total
           FROM public.violation_notifications vn
           JOIN public.students s ON s.id = vn.student_id
           LEFT JOIN public.classes c ON c.id = s.class_id
           ${countWhere}`,
          countParams
        );
        activeCount = Number(cnt?.total || 0);
      }

      return res.status(200).json({ rows, count: activeCount });
    }

    if (req.method === 'PATCH') {
      const caller = await requireAuth(req, res, ['guru_bk']);
      if (!caller) return;

      const { id, action, follow_up_notes, create_coaching } = req.body || {};
      if (!id || !action) {
        return res.status(400).json({ error: 'ID notifikasi dan aksi wajib diisi.' });
      }

      if (action === 'verify') {
        await query(
          `UPDATE public.violation_notifications
           SET status = 'diverifikasi', verified_by = $1, verified_at = now()
           WHERE id = $2`,
          [caller.id, id]
        );
        return res.status(200).json({ success: true });
      }

      if (action === 'complete') {
        if (!follow_up_notes || !String(follow_up_notes).trim()) {
          return res.status(400).json({ error: 'Catatan tindak lanjut wajib diisi.' });
        }

        const existing = await queryOne<{
          id: string;
          student_id: string;
          violation_count: number;
          period_key: string;
          status: string;
          verified_by: string | null;
          coaching_record_id: string | null;
        }>(`SELECT * FROM public.violation_notifications WHERE id = $1 LIMIT 1`, [id]);

        if (!existing) return res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
        if (existing.status === 'baru' || !existing.verified_by) {
          return res.status(400).json({
            error: 'Notifikasi pelanggaran wajib diverifikasi oleh Guru BK sebelum ditandai selesai.',
          });
        }

        let coachingId = existing.coaching_record_id;
        if (create_coaching && !coachingId) {
          const createdCoach = await queryOne<{ id: string }>(
            `INSERT INTO public.coaching_records
              (student_id, counselor_id, coaching_date, title, action_taken, follow_up_plan, status)
             VALUES ($1,$2,$3,$4,$5,$6,'berjalan')
             RETURNING id`,
            [
              existing.student_id,
              caller.id,
              getTodayWibDate(),
              `Tindak Lanjut Pelanggaran (${existing.violation_count}x Periode ${existing.period_key})`,
              String(follow_up_notes).trim(),
              'Pemantauan kedisiplinan berkala bersama wali kelas.',
            ]
          );
          coachingId = createdCoach?.id ?? null;
        }

        await query(
          `UPDATE public.violation_notifications
           SET status = 'selesai', follow_up_notes = $1, coaching_record_id = $2
           WHERE id = $3`,
          [String(follow_up_notes).trim(), coachingId, id]
        );
        return res.status(200).json({ success: true });
      }

      return res.status(400).json({ error: 'Aksi tidak dikenali.' });
    }

    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses notifikasi.' });
  }
}
