import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSessionProfile } from '../_lib/auth.js';
import { isDatabaseConfigured, queryOne } from '../_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  if (!isDatabaseConfigured()) {
    return res.status(200).json({
      configured: false,
      needsBootstrap: false,
      profile: null,
      studentRecord: null,
      homeroomClass: null,
      schoolSettings: null,
      activeAcademicYear: null,
    });
  }

  try {
    const [countRow, schoolSettings, activeAcademicYear, profile] = await Promise.all([
      queryOne<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.profiles`),
      queryOne(`SELECT * FROM public.school_settings LIMIT 1`),
      queryOne(`SELECT * FROM public.academic_years WHERE is_active = true LIMIT 1`),
      getSessionProfile(req),
    ]);

    const needsBootstrap = Number(countRow?.total || 0) === 0;

    let studentRecord = null;
    let homeroomClass = null;

    if (profile?.role === 'siswa') {
      studentRecord = await queryOne(
        `SELECT s.*,
          json_build_object('id', c.id, 'name', c.name, 'grade_level', c.grade_level, 'homeroom_teacher_id', c.homeroom_teacher_id) AS class_info
         FROM public.students s
         LEFT JOIN public.classes c ON c.id = s.class_id
         WHERE s.user_id = $1
         LIMIT 1`,
        [profile.id]
      );
    } else if (profile?.role === 'wali_kelas') {
      homeroomClass = await queryOne(
        `SELECT c.*,
          json_build_object('id', ay.id, 'name', ay.name, 'semester', ay.semester, 'start_date', ay.start_date, 'end_date', ay.end_date, 'is_active', ay.is_active) AS academic_year
         FROM public.classes c
         LEFT JOIN public.academic_years ay ON ay.id = c.academic_year_id
         WHERE c.homeroom_teacher_id = $1
         LIMIT 1`,
        [profile.id]
      );
    }

    return res.status(200).json({
      configured: true,
      needsBootstrap,
      profile,
      studentRecord,
      homeroomClass,
      schoolSettings,
      activeAcademicYear,
    });
  } catch (err) {
    return res.status(500).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Gagal memuat sesi.',
    });
  }
}
