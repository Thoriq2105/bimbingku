import { useCallback, useEffect, useState } from 'react';
import { Download, FileBarChart, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiGet } from '../lib/api';
import { formatDateId } from '../lib/format';
import type {
  CoachingRecord,
  ConsultationRequest,
  SchoolClass,
  Student,
  Violation,
} from '../types/database';
import {
  exportBkActivityReportPdf,
  exportCoachingReportPdf,
  exportConsultationReportPdf,
  exportViolationRecapPdf,
} from '../utils/pdfReports';

type ReportKind = 'consultations' | 'coaching' | 'violations' | 'activity';

interface ActivitySummary {
  totalStudents: number;
  totalConsultations: number;
  approvedConsultations: number;
  totalCoaching: number;
  completedCoaching: number;
  totalViolations: number;
  verifiedViolations: number;
  serviceCounts: Array<{ label: string; count: number }>;
}

export function ReportsPage() {
  const { profile, schoolSettings } = useAuth();
  const { showToast } = useToast();

  const [reportType, setReportType] = useState<ReportKind>('consultations');
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewCount, setPreviewCount] = useState<number>(0);

  const loadMeta = useCallback(async () => {
    const [clsRes, stuRes] = await Promise.all([
      apiGet<{ classes: SchoolClass[] }>('/api/classes'),
      apiGet<{ rows: Student[] }>('/api/students?mode=select'),
    ]);
    setClasses(clsRes.classes || []);
    setStudents(stuRes.rows || []);
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const filteredStudentsForSelect = classId ? students.filter((s) => s.class_id === classId) : students;

  const fetchFilteredDataset = useCallback(async () => {
    const qs = new URLSearchParams({
      type: reportType,
      class_id: classId,
      student_id: studentId,
      start_date: startDate,
      end_date: endDate,
    });
    const res = await apiGet<{
      rows?: ConsultationRequest[] | CoachingRecord[] | Violation[];
      summary?: ActivitySummary;
    }>(`/api/reports?${qs.toString()}`);
    return res;
  }, [reportType, classId, studentId, startDate, endDate]);

  useEffect(() => {
    let active = true;
    async function refreshPreview() {
      setLoadingPreview(true);
      try {
        const res = await fetchFilteredDataset();
        if (!active) return;
        if (res.rows) {
          setPreviewCount(res.rows.length);
        } else if (res.summary) {
          setPreviewCount(
            res.summary.totalConsultations + res.summary.totalCoaching + res.summary.totalViolations
          );
        }
      } catch {
        if (active) setPreviewCount(0);
      } finally {
        if (active) setLoadingPreview(false);
      }
    }
    refreshPreview();
    return () => {
      active = false;
    };
  }, [fetchFilteredDataset]);

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const selectedClass = classes.find((c) => c.id === classId)?.name || 'Semua Kelas';
      const selectedStudent = students.find((s) => s.id === studentId)?.full_name || 'Semua Siswa';
      const filterSummary = `Periode: ${formatDateId(startDate)} s.d. ${formatDateId(
        endDate
      )}  |  Kelas: ${selectedClass}  |  Siswa: ${selectedStudent}`;
      const printedBy = profile?.full_name || 'Guru BK';

      const data = await fetchFilteredDataset();

      if (reportType === 'consultations' && data.rows) {
        await exportConsultationReportPdf(
          data.rows as ConsultationRequest[],
          schoolSettings,
          filterSummary,
          printedBy
        );
      } else if (reportType === 'coaching' && data.rows) {
        await exportCoachingReportPdf(data.rows as CoachingRecord[], schoolSettings, filterSummary, printedBy);
      } else if (reportType === 'violations' && data.rows) {
        await exportViolationRecapPdf(data.rows as Violation[], schoolSettings, filterSummary, printedBy);
      } else if (reportType === 'activity' && data.summary) {
        await exportBkActivityReportPdf(data.summary, schoolSettings, filterSummary, printedBy);
      }

      showToast('Laporan PDF berhasil dibuat', 'success');
    } catch (err) {
      showToast('Gagal mengekspor PDF', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-secondary text-sidebar-active flex items-center justify-center shrink-0">
          <FileBarChart className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-headline text-headline-md text-primary">Pusat Laporan PDF BIMBINGKU</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Ekspor Laporan Konsultasi, Laporan Pembinaan, Rekap Pelanggaran, dan Laporan Aktivitas Layanan BK dengan filter siswa, kelas, dan periode.
          </p>
        </div>
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="md:col-span-2 lg:col-span-4">
          <label className="block font-label text-label-md mb-2">Jenis Laporan</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              { id: 'consultations', label: 'Laporan Konsultasi' },
              { id: 'coaching', label: 'Laporan Pembinaan' },
              { id: 'violations', label: 'Rekap Pelanggaran' },
              { id: 'activity', label: 'Aktivitas Layanan BK' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setReportType(item.id as ReportKind)}
                className={`p-3 rounded-sm border text-left font-label text-label-md transition-colors ${
                  reportType === item.id
                    ? 'bg-sidebar-active text-on-primary border-sidebar-active shadow-sm'
                    : 'bg-surface border-outline-variant text-on-surface hover:bg-secondary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Filter Kelas</label>
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setStudentId('');
            }}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Filter Siswa</label>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          >
            <option value="">Semua Siswa</option>
            {filteredStudentsForSelect.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name} ({s.nis})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          />
        </div>

        <div className="md:col-span-2 lg:col-span-4 pt-4 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="font-body text-body-md text-on-surface-variant">
            {loadingPreview ? (
              'Menghitung data terfilter...'
            ) : (
              <>
                Ditemukan <strong className="text-primary tabular-nums">{previewCount}</strong> rekaman yang sesuai filter
                untuk dicetak ke PDF.
              </>
            )}
          </div>
          <button
            type="button"
            disabled={exporting || loadingPreview}
            onClick={handleExportPdf}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-sm bg-primary text-on-primary font-label text-label-lg hover:bg-primary-hover shadow-sm disabled:opacity-60"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{exporting ? 'Menyiapkan PDF...' : 'Ekspor Laporan PDF'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
