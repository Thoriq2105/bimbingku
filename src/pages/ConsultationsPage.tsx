import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Check, Clock, Loader2, Plus, Search, X } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiGet, apiPatch, apiPost } from '../lib/api';
import { invalidateCache, subscribeCacheInvalidation } from '../lib/cache';
import {
  extractWibDateInput,
  extractWibTimeInput,
  formatDateId,
  getCurrentWibTime,
  getTodayWibDate,
} from '../lib/format';
import type { ConsultationRequest, ConsultationStatus, Student } from '../types/database';

const PAGE_SIZE = 10;
const CATEGORIES: ConsultationRequest['category'][] = ['Akademik', 'Pribadi', 'Sosial', 'Karir', 'Lainnya'];

export function ConsultationsPage() {
  const { profile, studentRecord } = useAuth();
  const { showToast } = useToast();

  const isStudent = profile?.role === 'siswa';
  const isGuruBk = profile?.role === 'guru_bk';

  const [rows, setRows] = useState<ConsultationRequest[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Create modal (Student request OR Guru BK direct schedule)
  const [createOpen, setCreateOpen] = useState(false);
  const [nextCode, setNextCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    student_id: '',
    category: 'Akademik' as ConsultationRequest['category'],
    reason: '',
    preferred_date: getTodayWibDate(),
    preferred_time: getCurrentWibTime(),
    location: 'Ruang BK',
  });

  // Review / Reschedule modal (Guru BK)
  const [reviewTarget, setReviewTarget] = useState<ConsultationRequest | null>(null);
  const [reviewForm, setReviewForm] = useState({
    status: 'disetujui' as ConsultationStatus,
    scheduled_date: '',
    scheduled_time: '09:00',
    location: 'Ruang BK',
    counselor_response: '',
  });

  const [cancelTarget, setCancelTarget] = useState<ConsultationRequest | null>(null);
  const [canceling, setCanceling] = useState(false);

  const loadStudents = useCallback(async () => {
    if (!isGuruBk) return;
    const res = await apiGet<{ rows: Student[] }>('/api/students?mode=select');
    setStudents(res.rows || []);
  }, [isGuruBk]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        search,
        status: statusFilter,
      });
      const res = await apiGet<{ rows: ConsultationRequest[]; count: number }>(`/api/consultations?${qs.toString()}`);
      setRows(res.rows || []);
      setTotalCount(res.count || 0);
    } catch (err) {
      showToast('Gagal memuat jadwal konsultasi', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadStudents();
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadStudents, loadData]);

  const openCreateModal = async () => {
    setCreateForm({
      student_id: isStudent ? studentRecord?.id || '' : students[0]?.id || '',
      category: 'Akademik',
      reason: '',
      preferred_date: getTodayWibDate(),
      preferred_time: getCurrentWibTime(),
      location: 'Ruang BK',
    });
    setCreateOpen(true);
    try {
      const res = await apiGet<{ code: string }>('/api/consultations?preview_code=1');
      if (res.code) setNextCode(res.code);
    } catch {
      // Ignore code preview error
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStudentId = isStudent ? studentRecord?.id : createForm.student_id;
    if (!targetStudentId || !createForm.reason.trim()) {
      showToast('Validasi gagal', 'warning', 'Pastikan siswa dan alasan/topik konsultasi telah diisi.');
      return;
    }

    setSaving(true);
    try {
      await apiPost('/api/consultations', createForm);

      invalidateCache(['dashboard:']);
      showToast(
        isStudent ? 'Pengajuan konsultasi terkirim' : 'Jadwal konsultasi dibuat',
        'success',
        isStudent ? 'Guru BK akan meninjau pengajuan Anda.' : undefined
      );
      setCreateOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal menyimpan pengajuan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const openReviewModal = (req: ConsultationRequest, defaultStatus: ConsultationStatus) => {
    const baseDate = req.scheduled_at
      ? extractWibDateInput(req.scheduled_at)
      : extractWibDateInput(req.preferred_date);
    const baseTime = req.scheduled_at
      ? extractWibTimeInput(req.scheduled_at, req.preferred_time)
      : req.preferred_time || getCurrentWibTime();
    setReviewTarget(req);
    setReviewForm({
      status: defaultStatus,
      scheduled_date: baseDate,
      scheduled_time: baseTime,
      location: req.location || 'Ruang BK',
      counselor_response: req.counselor_response || '',
    });
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !profile) return;

    setSaving(true);
    try {
      const scheduledAt =
        ['disetujui', 'dijadwalkan_ulang', 'selesai'].includes(reviewForm.status) && reviewForm.scheduled_date
          ? `${reviewForm.scheduled_date}T${reviewForm.scheduled_time || '09:00'}:00+07:00`
          : null;

      await apiPatch('/api/consultations', {
        id: reviewTarget.id,
        status: reviewForm.status,
        scheduled_at: scheduledAt,
        location: reviewForm.location.trim() || 'Ruang BK',
        counselor_response: reviewForm.counselor_response.trim(),
      });

      invalidateCache(['dashboard:']);
      showToast('Status konsultasi diperbarui', 'success');
      setReviewTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal memperbarui jadwal', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelStudent = async () => {
    if (!cancelTarget) return;
    setCanceling(true);
    try {
      await apiPatch('/api/consultations', { id: cancelTarget.id, status: 'dibatalkan' });
      invalidateCache(['dashboard:']);
      showToast('Pengajuan konsultasi dibatalkan', 'info');
      setCancelTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal membatalkan pengajuan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCanceling(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">
            {isStudent ? 'Pengajuan & Jadwal Konsultasi Saya' : 'Manajemen Jadwal Konsultasi'}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            {isStudent
              ? 'Ajukan sesi konsultasi mandiri dengan Guru BK dan pantau persetujuan jadwal Anda.'
              : 'Kelola antrean pengajuan siswa, setujui, ubah jadwal, atau tandai selesai.'}
          </p>
        </div>
        {(isStudent || isGuruBk) && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{isStudent ? 'Ajukan Konsultasi' : 'Buat Jadwal Baru'}</span>
          </button>
        )}
      </section>

      {isStudent && !studentRecord && (
        <div className="p-4 rounded-md bg-warning-container text-on-warning-container border border-warning/30 font-body text-body-md">
          Akun login Anda belum tertaut ke data profil siswa (NIS). Silakan hubungi Admin sekolah untuk menautkan akun.
        </div>
      )}

      {/* Search & Filter */}
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-4 shadow-sm grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari kode atau alasan konsultasi..."
            className="w-full pl-10 pr-4 py-2 rounded-sm border border-outline bg-surface text-body-md"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          >
            <option value="">Semua Status</option>
            <option value="diajukan">Menunggu</option>
            <option value="disetujui">Disetujui</option>
            <option value="dijadwalkan_ulang">Dijadwalkan Ulang</option>
            <option value="ditolak">Ditolak</option>
            <option value="selesai">Selesai</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </div>
      </section>

      {/* Table */}
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat jadwal...</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="w-6 h-6" />}
            title="Belum ada jadwal konsultasi"
            description="Pengajuan konsultasi dari siswa maupun jadwal dari Guru BK akan tampil di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">Kode & Usulan</th>
                  {!isStudent && <th className="py-3 px-4">Siswa</th>}
                  <th className="py-3 px-4">Kategori & Alasan</th>
                  <th className="py-3 px-4">Jadwal Final & Catatan BK</th>
                  <th className="py-3 px-4">Status</th>
                  {(isGuruBk || isStudent) && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {rows.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container-low/70">
                    <td className="py-3 px-4 align-top">
                      <span className="font-mono text-mono-sm text-primary block">{item.code}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {formatDateId(item.preferred_date)} • {item.preferred_time}
                      </span>
                    </td>
                    {!isStudent && (
                      <td className="py-3 px-4 align-top">
                        <p className="font-title text-title-md text-on-surface">{item.student?.full_name}</p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {item.student?.class_info?.name || '-'}
                        </p>
                      </td>
                    )}
                    <td className="py-3 px-4 align-top max-w-xs">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-secondary text-primary font-label text-label-sm mb-1">
                        {item.category}
                      </span>
                      <p className="font-body text-body-sm text-on-surface">{item.reason}</p>
                    </td>
                    <td className="py-3 px-4 align-top">
                      {item.scheduled_at ? (
                        <p className="font-title text-title-md text-primary">
                          {formatDateId(item.scheduled_at, true)} ({item.location})
                        </p>
                      ) : (
                        <p className="font-body text-body-sm text-on-surface-variant">Menunggu penjadwalan</p>
                      )}
                      {item.counselor_response && (
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          Catatan BK: {item.counselor_response}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusBadge status={item.status} />
                    </td>
                    {(isGuruBk || isStudent) && (
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        {isGuruBk && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openReviewModal(item, 'disetujui')}
                              title="Setujui / Selesaikan"
                              className="p-2 rounded-sm bg-success-container text-on-success-container hover:bg-green-200"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openReviewModal(item, 'dijadwalkan_ulang')}
                              title="Ubah Jadwal"
                              className="p-2 rounded-sm bg-secondary text-primary hover:bg-secondary-hover"
                            >
                              <Clock className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openReviewModal(item, 'ditolak')}
                              title="Tolak"
                              className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        {isStudent && item.status === 'diajukan' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(item)}
                            className="px-2.5 py-1 rounded-sm bg-error-container text-on-error-container font-label text-label-sm"
                          >
                            Batalkan
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />
      </section>

      {/* Create Request / Schedule Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isStudent ? 'Ajukan Konsultasi Mandiri' : 'Buat Jadwal Konsultasi'}
        subtitle={nextCode ? `Nomor Pengajuan: ${nextCode}` : undefined}
      >
        <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4">
          {isGuruBk && (
            <div>
              <label className="block font-label text-label-md mb-1">Siswa *</label>
              <select
                required
                value={createForm.student_id}
                onChange={(e) => setCreateForm({ ...createForm, student_id: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="">-- Pilih Siswa --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} — {s.class_info?.name || '-'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-label text-label-md mb-1">Kategori Konsultasi *</label>
            <select
              value={createForm.category}
              onChange={(e) => setCreateForm({ ...createForm, category: e.target.value as ConsultationRequest['category'] })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={createForm.preferred_date}
                onChange={(e) => setCreateForm({ ...createForm, preferred_date: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Jam (WIB) *</label>
              <input
                type="time"
                required
                value={createForm.preferred_time}
                onChange={(e) => setCreateForm({ ...createForm, preferred_time: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          </div>

          {isGuruBk && (
            <div>
              <label className="block font-label text-label-md mb-1">Lokasi</label>
              <input
                value={createForm.location}
                onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          )}

          <div>
            <label className="block font-label text-label-md mb-1">Alasan / Hal yang Ingin Dibahas *</label>
            <textarea
              required
              rows={3}
              value={createForm.reason}
              onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
              placeholder="Ceritakan singkat hal yang ingin Anda konsultasikan dengan Guru BK..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || (isStudent && !studentRecord)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isStudent ? 'Kirim Pengajuan' : 'Simpan Jadwal'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Guru BK Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Proses Pengajuan ${reviewTarget?.code || ''}`}
        subtitle={reviewTarget ? `${reviewTarget.student?.full_name} (${reviewTarget.student?.class_info?.name || '-'})` : undefined}
      >
        <form onSubmit={handleSaveReview} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Keputusan Status</label>
            <select
              value={reviewForm.status}
              onChange={(e) => setReviewForm({ ...reviewForm, status: e.target.value as ConsultationStatus })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="disetujui">Disetujui</option>
              <option value="dijadwalkan_ulang">Dijadwalkan Ulang</option>
              <option value="selesai">Tandai Selesai</option>
              <option value="ditolak">Tolak Pengajuan</option>
            </select>
          </div>

          {reviewForm.status !== 'ditolak' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">Tanggal Jadwal</label>
                  <input
                    type="date"
                    required
                    value={reviewForm.scheduled_date}
                    onChange={(e) => setReviewForm({ ...reviewForm, scheduled_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Jam</label>
                  <input
                    type="time"
                    required
                    value={reviewForm.scheduled_time}
                    onChange={(e) => setReviewForm({ ...reviewForm, scheduled_time: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Lokasi / Ruang</label>
                <input
                  value={reviewForm.location}
                  onChange={(e) => setReviewForm({ ...reviewForm, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
                />
              </div>
            </>
          )}

          <div>
            <label className="block font-label text-label-md mb-1">Tanggapan / Catatan untuk Siswa</label>
            <textarea
              rows={3}
              value={reviewForm.counselor_response}
              onChange={(e) => setReviewForm({ ...reviewForm, counselor_response: e.target.value })}
              placeholder="Catatan konfirmasi atau alasan penyesuaian jadwal..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Keputusan</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelStudent}
        loading={canceling}
        title="Batalkan Pengajuan"
        message={`Batalkan pengajuan konsultasi ${cancelTarget?.code}?`}
        confirmLabel="Ya, Batalkan"
      />
    </div>
  );
}
