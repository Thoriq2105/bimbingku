import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BellRing,
  BookOpenCheck,
  CalendarClock,
  ClipboardCheck,
  HeartHandshake,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { apiGet } from '../lib/api';
import { getCached, setCached, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId, formatTimeWib, getInitials } from '../lib/format';
import type {
  CoachingRecord,
  ConsultationRequest,
  SchoolAnnouncement,
  StudentSharedRecord,
  Violation,
  ViolationNotification,
} from '../types/database';

interface DashboardSummary {
  totalStudents: number;
  pendingConsultations: number;
  todayScheduleCount: number;
  totalViolations: number;
  verifiedViolations: number;
  activeCoachingCount: number;
  totalCoachingCount: number;
  completedCoachingCount: number;
  counselingCount: number;
  unverifiedNotifCount: number;
  unverifiedNotifs: ViolationNotification[];
  todaySchedules: ConsultationRequest[];
  recentConsultations: ConsultationRequest[];
  recentCoaching: CoachingRecord[];
  recentViolations: Violation[];
  sharedRecords: StudentSharedRecord[];
  announcements: SchoolAnnouncement[];
  monthlySeries: Array<{ label: string; count: number }>;
}

function buildSvgAreaPath(series: Array<{ label: string; count: number }>) {
  const maxVal = Math.max(4, ...series.map((s) => s.count));
  const width = 600;
  const topPad = 24;
  const bottomY = 132;
  const usableH = bottomY - topPad;
  const stepX = series.length > 1 ? width / (series.length - 1) : width;

  const points = series.map((item, idx) => {
    const x = Math.round(idx * stepX);
    const y = Math.round(bottomY - (item.count / maxVal) * usableH);
    return { x, y };
  });

  if (points.length === 0) return { line: '', area: '', points: [] as Array<{ x: number; y: number }> };

  let line = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = Math.round((prev.x + curr.x) / 2);
    line += ` C${cx},${prev.y} ${cx},${curr.y} ${curr.x},${curr.y}`;
  }

  const area = `${line} L${points[points.length - 1].x},140 L${points[0].x},140 Z`;
  return { line, area, points };
}

export function DashboardPage() {
  const { profile, studentRecord, homeroomClass, activeAcademicYear } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    const cacheKey = `dashboard:${profile.id}:${profile.role}`;
    const cached = getCached<DashboardSummary>(cacheKey, 2 * 60 * 1000);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const summary = await apiGet<DashboardSummary>('/api/dashboard');
      setCached(cacheKey, summary);
      setData(summary);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadDashboard();
    return subscribeCacheInvalidation(() => {
      loadDashboard();
    });
  }, [loadDashboard]);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-md bg-surface-elevated/70 border border-outline-variant" />
        ))}
        <div className="sm:col-span-2 lg:col-span-2 h-64 rounded-md bg-surface-elevated/70 border border-outline-variant" />
        <div className="h-64 rounded-md bg-surface-elevated/70 border border-outline-variant" />
      </div>
    );
  }

  // ==================== PORTAL SISWA DASHBOARD ====================
  if (profile?.role === 'siswa') {
    return (
      <div className="flex flex-col gap-gutter-md">
        {/* Student Identity Banner */}
        <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-b from-sidebar-start to-sidebar-end text-on-sidebar font-title text-title-lg flex items-center justify-center shrink-0 border border-outline-variant">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name} className="w-full h-full object-cover" />
              ) : (
                getInitials(profile.full_name)
              )}
            </div>
            <div>
              <h2 className="font-title text-title-lg text-on-surface">{studentRecord?.full_name || profile.full_name}</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                NIS: <span className="font-mono">{studentRecord?.nis || profile.nip_nis || '-'}</span> • Kelas{' '}
                {studentRecord?.class_info?.name || '-'}
              </p>
            </div>
          </div>
          <Link
            to="/consultations"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary transition-colors duration-state-change"
          >
            <HeartHandshake className="w-4 h-4" />
            <span>Ajukan Konsultasi Mandiri</span>
          </Link>
        </section>

        {/* 3-Column KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Jadwal Disetujui</p>
              <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">{data.todayScheduleCount}</p>
              <p className="font-body text-body-sm text-success mt-1">{data.pendingConsultations} menunggu konfirmasi</p>
            </div>
            <div className="w-11 h-11 rounded-full bg-secondary text-sidebar-active flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
          </article>

          <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Catatan Perkembangan</p>
              <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">{data.sharedRecords.length}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Disetujui Guru BK</p>
            </div>
            <div className="w-11 h-11 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </article>

          <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Catatan Kedisiplinan</p>
              <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">{data.totalViolations}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Riwayat pelanggaran pribadi</p>
            </div>
            <div className="w-11 h-11 rounded-full bg-accent-rose-container text-accent-rose flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </article>
        </section>

        {/* Schedules + Shared Progress + Announcements */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          <article className="lg:col-span-6 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-lg text-on-surface">Pengajuan & Jadwal Konsultasi</h3>
              <Link to="/consultations" className="font-label text-label-md text-sidebar-active hover:text-primary">
                Lihat semua
              </Link>
            </div>
            {data.recentConsultations.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant py-6 text-center">
                Belum ada pengajuan konsultasi. Anda dapat mengajukan jadwal kapan saja.
              </p>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {data.recentConsultations.map((c) => (
                  <li key={c.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-on-surface">{c.category}</p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{c.reason}</p>
                      <p className="font-body text-body-sm text-primary mt-1">
                        {c.scheduled_at
                          ? `Jadwal: ${formatDateId(c.scheduled_at, true)} • ${c.location}`
                          : `Usulan: ${formatDateId(c.preferred_date)} (${c.preferred_time})`}
                      </p>
                    </div>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="lg:col-span-6 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-lg text-on-surface">Perkembangan Pribadi & Layanan</h3>
              <Link to="/shared-records" className="font-label text-label-md text-sidebar-active hover:text-primary">
                Detail
              </Link>
            </div>
            {data.sharedRecords.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant py-6 text-center">
                Belum ada ringkasan layanan atau perkembangan yang dibagikan Guru BK.
              </p>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {data.sharedRecords.slice(0, 4).map((rec) => (
                  <li key={rec.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface">{rec.title}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">{formatDateId(rec.record_date)}</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">{rec.shared_summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </section>

        {/* School Announcements */}
        <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <Megaphone className="w-5 h-5 text-sidebar-active" />
              <h3 className="font-title text-title-lg text-on-surface">Pemberitahuan Sekolah</h3>
            </div>
            <Link to="/announcements" className="font-label text-label-md text-sidebar-active hover:text-primary">
              Semua pengumuman
            </Link>
          </div>
          {data.announcements.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">Belum ada pengumuman terbaru.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.announcements.map((a) => (
                <div key={a.id} className="p-4 rounded-sm bg-surface-container-low border border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-title text-title-md text-on-surface">{a.title}</h4>
                    <span className="font-body text-body-sm text-on-surface-variant shrink-0">
                      {formatDateId(a.published_at)}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant mt-1.5">{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ==================== STAFF DASHBOARDS (GURU BK / ADMIN / WALI KELAS / KEPSEK) ====================
  const svgChart = buildSvgAreaPath(data.monthlySeries);
  const firstUrgent = data.unverifiedNotifs[0];
  const consultationCompletionPct =
    data.recentConsultations.length > 0
      ? Math.round(
          (data.recentConsultations.filter((c) => c.status === 'selesai' || c.status === 'disetujui').length /
            data.recentConsultations.length) *
            100
        )
      : 0;
  const coachingPct =
    data.totalCoachingCount > 0 ? Math.round((data.completedCoachingCount / data.totalCoachingCount) * 100) : 0;
  const violationVerifyPct =
    data.totalViolations > 0 ? Math.round((data.verifiedViolations / data.totalViolations) * 100) : 0;

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Urgent 3+ Violation Verification Alert */}
      {data.unverifiedNotifs.length > 0 && (
        <section
          aria-label="Notifikasi pelanggaran perlu verifikasi"
          className="bg-surface-elevated/90 border border-warning/35 rounded-md p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                {data.unverifiedNotifCount > 0
                  ? `${data.unverifiedNotifCount} Siswa Mencapai Ambang Batas Pelanggaran (3+ Kali)`
                  : `${data.unverifiedNotifs.length} Notifikasi Pelanggaran Sedang Ditindaklanjuti`}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {firstUrgent?.student?.full_name} ({firstUrgent?.student?.class_info?.name || '-'}) tercatat{' '}
                {firstUrgent?.violation_count} kali pelanggaran pada periode {firstUrgent?.period_key}. Guru BK wajib
                melakukan verifikasi sebelum ditandai selesai.
              </p>
            </div>
          </div>
          <Link
            to="/notifications"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover shrink-0 whitespace-nowrap transition-colors duration-state-change"
          >
            <span>Periksa & Verifikasi</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      )}

      {/* Top 3 KPI Cards (Grid 2-3 Columns, Anti-Tumpuk) */}
      <section aria-label="Statistik utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
        <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between gap-4">
          <div>
            <p className="font-label text-label-md text-on-surface-variant">
              {profile?.role === 'wali_kelas' ? `Siswa Kelas ${homeroomClass?.name || ''}` : 'Total Siswa Aktif'}
            </p>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">{data.totalStudents}</p>
            <p className="font-body text-body-sm text-success mt-1">
              {activeAcademicYear ? `TA ${activeAcademicYear.name} • ${activeAcademicYear.semester}` : 'Tahun ajaran aktif'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-secondary text-sidebar-active flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </article>

        <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between gap-4">
          <div>
            <p className="font-label text-label-md text-on-surface-variant">
              {profile?.role === 'wali_kelas' ? 'Pembinaan Kelas Aktif' : 'Konsultasi Menunggu'}
            </p>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">
              {profile?.role === 'wali_kelas' ? data.activeCoachingCount : data.pendingConsultations}
            </p>
            <p className="font-body text-body-sm text-warning mt-1">
              {profile?.role === 'wali_kelas'
                ? `${data.totalCoachingCount} total catatan pembinaan`
                : `${data.todayScheduleCount} jadwal disetujui hari ini`}
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-accent-rose-container text-accent-rose flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
        </article>

        <article className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between gap-4 sm:col-span-2 lg:col-span-1">
          <div>
            <p className="font-label text-label-md text-on-surface-variant">Pelanggaran & Tindak Lanjut</p>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-1">
              {data.totalViolations}{' '}
              <span className="text-body-md font-body text-on-surface-variant">/ {data.activeCoachingCount} aktif</span>
            </p>
            <p className="font-body text-body-sm text-error mt-1">
              {data.unverifiedNotifCount} notifikasi perlu verifikasi BK
            </p>
          </div>
          <div className="w-11 h-11 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
        </article>
      </section>

      {/* Middle Row: Smooth SVG Area Chart (8 col) + Today's Schedule / Notifications (4 col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        <article className="lg:col-span-8 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4">
          <header className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-accent-rose-container text-accent-rose flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-title text-title-lg text-on-surface">Statistik Aktivitas Layanan BK</h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Tren sesi konseling, konsultasi selesai, dan pembinaan 6 bulan terakhir
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
              Semester Berjalan
            </span>
          </header>

          <div className="flex items-baseline gap-2">
            <span className="font-headline text-display-lg text-on-surface tabular-nums">
              {data.monthlySeries.reduce((acc, s) => acc + s.count, 0)}
            </span>
            <span className="font-body text-body-md text-on-surface-variant">aktivitas tercatat</span>
          </div>

          <div className="w-full">
            <svg viewBox="0 0 600 155" className="w-full h-40 overflow-visible" role="img" aria-label="Grafik layanan BK 6 bulan">
              <defs>
                <linearGradient id="roseArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E86A7A" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#E86A7A" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="0" y1="30" x2="600" y2="30" stroke="#DCE5F2" strokeDasharray="4 4" />
              <line x1="0" y1="75" x2="600" y2="75" stroke="#DCE5F2" strokeDasharray="4 4" />
              <line x1="0" y1="120" x2="600" y2="120" stroke="#DCE5F2" strokeDasharray="4 4" />
              {svgChart.area && <path d={svgChart.area} fill="url(#roseArea)" />}
              {svgChart.line && (
                <path d={svgChart.line} fill="none" stroke="#E86A7A" strokeWidth="3" strokeLinecap="round" />
              )}
              {svgChart.points.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={i === svgChart.points.length - 1 ? 5 : 4}
                  fill={i === svgChart.points.length - 1 ? '#E86A7A' : '#FFFFFF'}
                  stroke={i === svgChart.points.length - 1 ? '#FFFFFF' : '#E86A7A'}
                  strokeWidth="2.5"
                />
              ))}
            </svg>
            <div className="grid grid-cols-6 text-center pt-1">
              {data.monthlySeries.map((m, idx) => (
                <span
                  key={m.label}
                  className={`font-label text-label-sm ${
                    idx === data.monthlySeries.length - 1 ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {m.label} ({m.count})
                </span>
              ))}
            </div>
          </div>
        </article>

        <article className="lg:col-span-4 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <header className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">
                  {profile?.role === 'wali_kelas' ? 'Pelanggaran Kelas Terbaru' : 'Jadwal Konsultasi'}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {profile?.role === 'wali_kelas' ? homeroomClass?.name || 'Kelas Binaan' : 'Jadwal disetujui terdekat'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-secondary text-primary font-label text-label-sm tabular-nums">
                {profile?.role === 'wali_kelas' ? `${data.recentViolations.length} Catatan` : `${data.todaySchedules.length} Sesi`}
              </span>
            </header>

            {profile?.role === 'wali_kelas' ? (
              <ul className="flex flex-col gap-3">
                {data.recentViolations.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
                    Belum ada pelanggaran tercatat di kelas ini.
                  </p>
                ) : (
                  data.recentViolations.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-on-surface truncate">{v.student?.full_name}</p>
                        <p className="font-body text-body-sm text-on-surface-variant truncate">{v.category?.name}</p>
                      </div>
                      <StatusBadge status={v.verification_status} />
                    </li>
                  ))
                )}
              </ul>
            ) : (
              <ul className="flex flex-col gap-3.5">
                {data.todaySchedules.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
                    Belum ada jadwal konsultasi yang disetujui.
                  </p>
                ) : (
                  data.todaySchedules.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3">
                      <span className="font-label text-label-md text-on-surface-variant tabular-nums w-24 shrink-0">
                        {item.scheduled_at
                          ? formatTimeWib(item.scheduled_at)
                          : `${item.preferred_time} WIB`}
                      </span>
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-secondary text-primary font-label text-label-sm flex items-center justify-center shrink-0">
                          {getInitials(item.student?.full_name)}
                        </div>
                        <span className="font-title text-title-md text-on-surface truncate">
                          {item.student?.full_name || '-'}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          <Link
            to={profile?.role === 'wali_kelas' ? '/violations' : '/consultations'}
            className="pt-3 border-t border-outline-variant text-center font-label text-label-md text-sidebar-active hover:text-primary"
          >
            {profile?.role === 'wali_kelas' ? 'Lihat semua pelanggaran' : 'Lihat semua jadwal'}
          </Link>
        </article>
      </section>

      {/* Bottom Row: Recent Consultations / Coaching (6 col) + Service Breakdown Progress (6 col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        <article className="lg:col-span-6 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-on-surface">
              {profile?.role === 'wali_kelas' || profile?.role === 'admin'
                ? 'Daftar Pembinaan Terbaru'
                : 'Konsultasi Terbaru'}
            </h2>
            <Link
              to={profile?.role === 'wali_kelas' || profile?.role === 'admin' ? '/coaching' : '/consultations'}
              className="font-label text-label-md text-sidebar-active hover:text-primary"
            >
              Lihat semua
            </Link>
          </header>

          {profile?.role === 'wali_kelas' || profile?.role === 'admin' ? (
            data.recentCoaching.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant py-6 text-center">
                Belum ada catatan pembinaan siswa.
              </p>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {data.recentCoaching.slice(0, 4).map((c) => (
                  <li key={c.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-secondary text-primary font-label text-label-md flex items-center justify-center shrink-0">
                        {getInitials(c.student?.full_name)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-on-surface truncate">{c.student?.full_name}</p>
                        <p className="font-body text-body-sm text-on-surface-variant truncate">
                          {c.student?.class_info?.name || '-'} • {c.title}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={c.status} />
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                        {formatDateId(c.coaching_date)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : data.recentConsultations.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant py-6 text-center">
              Belum ada pengajuan konsultasi terbaru.
            </p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {data.recentConsultations.map((c) => (
                <li key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-secondary text-primary font-label text-label-md flex items-center justify-center shrink-0">
                      {getInitials(c.student?.full_name)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-on-surface truncate">{c.student?.full_name}</p>
                      <p className="font-body text-body-sm text-on-surface-variant truncate">
                        {c.student?.class_info?.name || '-'} • {c.category}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={c.status} />
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                      {formatDateId(c.preferred_date)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="lg:col-span-6 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-on-surface">Rekap Layanan & Tindak Lanjut</h2>
            <span className="font-body text-body-sm text-on-surface-variant">
              {activeAcademicYear ? `${activeAcademicYear.semester} ${activeAcademicYear.name}` : 'Periode Aktif'}
            </span>
          </header>

          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-secondary text-sidebar-active flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-title text-title-md text-on-surface">Konsultasi Ditindaklanjuti</span>
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {consultationCompletionPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container overflow-hidden">
                  <div className="h-full rounded-full bg-sidebar-active" style={{ width: `${consultationCompletionPct}%` }} />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-accent-rose-container text-accent-rose flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-title text-title-md text-on-surface">Penyelesaian Pembinaan</span>
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {data.completedCoachingCount}{' '}
                    <span className="text-on-surface-variant font-body">/ {data.totalCoachingCount}</span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container overflow-hidden">
                  <div className="h-full rounded-full bg-accent-rose" style={{ width: `${coachingPct}%` }} />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-primary-container text-accent-violet flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-title text-title-md text-on-surface">Verifikasi Pelanggaran Selesai</span>
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {data.verifiedViolations}{' '}
                    <span className="text-on-surface-variant font-body">/ {data.totalViolations}</span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container overflow-hidden">
                  <div className="h-full rounded-full bg-accent-violet" style={{ width: `${violationVerifyPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
            <span className="font-body text-body-sm text-on-surface-variant">
              {profile?.role === 'guru_bk'
                ? `${data.counselingCount} sesi konseling tersimpan`
                : 'Layanan bimbingan dan konseling terpadu'}
            </span>
            {['admin', 'guru_bk', 'kepala_sekolah'].includes(profile?.role || '') && (
              <Link to="/reports" className="font-label text-label-md text-sidebar-active hover:text-primary">
                Buka Laporan PDF
              </Link>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
