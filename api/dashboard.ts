import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStudentIdForUser, requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  try {
    const caller = await requireAuth(req, res);
    if (!caller) return;

    const months: Array<{ ym: string; label: string; count: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const ym = d.toISOString().slice(0, 7);
      const label = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d);
      months.push({ ym, label, count: 0 });
    }

    if (caller.role === 'siswa') {
      const studentId = await getStudentIdForUser(caller.id);
      if (!studentId) {
        return res.status(200).json({
          totalStudents: 1,
          pendingConsultations: 0,
          todayScheduleCount: 0,
          totalViolations: 0,
          verifiedViolations: 0,
          activeCoachingCount: 0,
          totalCoachingCount: 0,
          completedCoachingCount: 0,
          counselingCount: 0,
          unverifiedNotifCount: 0,
          unverifiedNotifs: [],
          todaySchedules: [],
          recentConsultations: [],
          recentCoaching: [],
          recentViolations: [],
          sharedRecords: [],
          announcements: await query(
            `SELECT a.*, json_build_object('id', p.id, 'full_name', p.full_name) AS author
             FROM public.school_announcements a
             LEFT JOIN public.profiles p ON p.id = a.created_by
             WHERE a.is_published = true AND a.target_role IN ('all', 'siswa')
             ORDER BY a.published_at DESC LIMIT 5`
          ),
          monthlySeries: months.map(({ label, count }) => ({ label, count })),
        });
      }

      const [consultations, sharedRecords, coaching, violations, announcements] = await Promise.all([
        query<{ status: string }>(
          `SELECT cr.*, json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
           FROM public.consultation_requests cr
           LEFT JOIN public.profiles p ON p.id = cr.counselor_id
           WHERE cr.student_id = $1
           ORDER BY cr.created_at DESC LIMIT 10`,
          [studentId]
        ),
        query(
          `SELECT sr.*, json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
           FROM public.student_shared_records sr
           LEFT JOIN public.profiles p ON p.id = sr.counselor_id
           WHERE sr.student_id = $1 AND sr.is_approved = true
           ORDER BY sr.record_date DESC LIMIT 10`,
          [studentId]
        ),
        query(
          `SELECT c.*, json_build_object('id', p.id, 'full_name', p.full_name) AS counselor
           FROM public.coaching_records c
           LEFT JOIN public.profiles p ON p.id = c.counselor_id
           WHERE c.student_id = $1 AND c.is_shared_with_student = true
           ORDER BY c.coaching_date DESC LIMIT 5`,
          [studentId]
        ),
        query(
          `SELECT v.*, json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category
           FROM public.violations v
           LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
           WHERE v.student_id = $1
           ORDER BY v.incident_date DESC LIMIT 10`,
          [studentId]
        ),
        query(
          `SELECT a.*, json_build_object('id', p.id, 'full_name', p.full_name) AS author
           FROM public.school_announcements a
           LEFT JOIN public.profiles p ON p.id = a.created_by
           WHERE a.is_published = true AND a.target_role IN ('all', 'siswa')
           ORDER BY a.published_at DESC LIMIT 5`
        ),
      ]);

      const approved = consultations.filter((c) => c.status === 'disetujui' || c.status === 'dijadwalkan_ulang');
      return res.status(200).json({
        totalStudents: 1,
        pendingConsultations: consultations.filter((c) => c.status === 'diajukan').length,
        todayScheduleCount: approved.length,
        totalViolations: violations.length,
        verifiedViolations: 0,
        activeCoachingCount: coaching.length,
        totalCoachingCount: coaching.length,
        completedCoachingCount: 0,
        counselingCount: 0,
        unverifiedNotifCount: 0,
        unverifiedNotifs: [],
        todaySchedules: approved.slice(0, 4),
        recentConsultations: consultations.slice(0, 5),
        recentCoaching: coaching,
        recentViolations: violations,
        sharedRecords,
        announcements,
        monthlySeries: months.map(({ label, count }) => ({ label, count })),
      });
    }

    // Staff roles
    const isHomeroom = caller.role === 'wali_kelas';
    const homeroomFilter = isHomeroom ? `AND c.homeroom_teacher_id = $1` : '';
    const homeroomParams = isHomeroom ? [caller.id] : [];

    const [stuCountRow, consultations, coaching, violations, notifs, announcements, counselingRows] =
      await Promise.all([
        queryOne<{ total: string }>(
          `SELECT COUNT(*)::text AS total
           FROM public.students s
           JOIN public.classes c ON c.id = s.class_id
           WHERE s.status = 'aktif' ${homeroomFilter}`,
          homeroomParams
        ),
        isHomeroom
          ? Promise.resolve([])
          : query<{ status: string; preferred_date: string; scheduled_at: string | null }>(
              `SELECT cr.*,
                json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
                  'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
               FROM public.consultation_requests cr
               JOIN public.students s ON s.id = cr.student_id
               LEFT JOIN public.classes c ON c.id = s.class_id
               ORDER BY cr.created_at DESC LIMIT 100`
            ),
        query<{ status: string; coaching_date: string }>(
          `SELECT cr.*,
            json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
              'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.coaching_records cr
           JOIN public.students s ON s.id = cr.student_id
           LEFT JOIN public.classes c ON c.id = s.class_id
           WHERE 1=1 ${homeroomFilter}
           ORDER BY cr.coaching_date DESC LIMIT 100`,
          homeroomParams
        ),
        query<{ verification_status: string; incident_date: string }>(
          `SELECT v.*,
            json_build_object('id', vc.id, 'name', vc.name, 'severity', vc.severity) AS category,
            json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
              'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.violations v
           LEFT JOIN public.violation_categories vc ON vc.id = v.category_id
           JOIN public.students s ON s.id = v.student_id
           LEFT JOIN public.classes c ON c.id = s.class_id
           WHERE 1=1 ${homeroomFilter}
           ORDER BY v.incident_date DESC LIMIT 100`,
          homeroomParams
        ),
        query<{ status: string }>(
          `SELECT vn.*,
            json_build_object('id', s.id, 'nis', s.nis, 'full_name', s.full_name,
              'class_info', json_build_object('id', c.id, 'name', c.name)) AS student
           FROM public.violation_notifications vn
           JOIN public.students s ON s.id = vn.student_id
           LEFT JOIN public.classes c ON c.id = s.class_id
           WHERE vn.status IN ('baru', 'diverifikasi') ${homeroomFilter}
           ORDER BY vn.created_at DESC LIMIT 20`,
          homeroomParams
        ),
        query(
          `SELECT a.*, json_build_object('id', p.id, 'full_name', p.full_name) AS author
           FROM public.school_announcements a
           LEFT JOIN public.profiles p ON p.id = a.created_by
           WHERE a.is_published = true ${
             caller.role === 'wali_kelas' || caller.role === 'kepala_sekolah'
               ? `AND a.target_role IN ('all', 'guru')`
               : ''
           }
           ORDER BY a.published_at DESC LIMIT 4`
        ),
        caller.role === 'guru_bk'
          ? query<{ id: string; session_date: string }>(
              `SELECT id, to_char(session_date, 'YYYY-MM-DD') AS session_date FROM public.counseling_sessions LIMIT 300`
            )
          : Promise.resolve([]),
      ]);

    const todayIso = new Date().toISOString().slice(0, 10);
    const todaySchedules = consultations.filter((c) => {
      if (!['disetujui', 'dijadwalkan_ulang'].includes(c.status)) return false;
      const d = (c.scheduled_at ? String(c.scheduled_at) : String(c.preferred_date || '')).slice(0, 10);
      return d === todayIso;
    });

    const trendDates = [
      ...counselingRows.map((x) => x.session_date),
      ...consultations.filter((c) => c.status === 'selesai').map((c) => String(c.preferred_date || '')),
      ...coaching.map((c) => String(c.coaching_date || '')),
    ];
    trendDates.forEach((dateStr) => {
      const ym = String(dateStr || '').slice(0, 7);
      const bucket = months.find((m) => m.ym === ym);
      if (bucket) bucket.count += 1;
    });

    return res.status(200).json({
      totalStudents: Number(stuCountRow?.total || 0),
      pendingConsultations: consultations.filter((c) => c.status === 'diajukan').length,
      todayScheduleCount: todaySchedules.length,
      totalViolations: violations.filter((v) => v.verification_status !== 'ditolak').length,
      verifiedViolations: violations.filter((v) => v.verification_status === 'terverifikasi').length,
      activeCoachingCount: coaching.filter((c) => c.status !== 'selesai').length,
      totalCoachingCount: coaching.length,
      completedCoachingCount: coaching.filter((c) => c.status === 'selesai').length,
      counselingCount: counselingRows.length,
      unverifiedNotifCount: notifs.filter((n) => n.status === 'baru').length,
      unverifiedNotifs: notifs,
      todaySchedules: (
        todaySchedules.length > 0 ? todaySchedules : consultations.filter((c) => c.status === 'disetujui')
      ).slice(0, 5),
      recentConsultations: consultations.slice(0, 4),
      recentCoaching: coaching.slice(0, 5),
      recentViolations: violations.slice(0, 5),
      sharedRecords: [],
      announcements,
      monthlySeries: months.map(({ label, count }) => ({ label, count })),
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat dashboard.' });
  }
}
