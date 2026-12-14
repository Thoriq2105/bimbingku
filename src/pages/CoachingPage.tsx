import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, FileText, Loader2, Plus, Search, Trash2, TrendingUp } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { invalidateCache, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { CoachingRecord, CoachingStatus, Student } from '../types/database';
import { exportCoachingSummonsPdf } from '../utils/pdfReports';

const PAGE_SIZE = 10;

export function CoachingPage() {
  const { profile, schoolSettings } = useAuth();
  const { showToast } = useToast();
  const isGuruBk = profile?.role === 'guru_bk';

  const [rows, setRows] = useState<CoachingRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextCode, setNextCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    student_id: '',
    coaching_date: new Date().toISOString().slice(0, 10),
    title: '',
    action_taken: '',
    follow_up_plan: '',
    evaluation_date: '',
    status: 'direncanakan' as CoachingStatus,
    evaluation_notes: '',
    is_shared_with_student: false,
  });

  const [deleteTarget, setDeleteTarget] = useState<CoachingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      const res = await apiGet<{ rows: CoachingRecord[]; count: number }>(`/api/coaching?${qs.toString()}`);
      setRows(res.rows || []);
      setTotalCount(res.count || 0);
    } catch (err) {
      showToast('Gagal memuat data pembinaan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadStudents();
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadStudents, loadData]);

  const openCreate = async () => {
    setEditingId(null);
    setForm({
      student_id: students[0]?.id || '',
      coaching_date: new Date().toISOString().slice(0, 10),
      title: '',
      action_taken: '',
      follow_up_plan: '',
      evaluation_date: '',
      status: 'direncanakan',
      evaluation_notes: '',
      is_shared_with_student: false,
    });
    setModalOpen(true);
    try {
      const res = await apiGet<{ code: string }>('/api/coaching?preview_code=1');
      if (res.code) setNextCode(res.code);
    } catch {
      // Ignore code preview error
    }
  };

  const openEdit = (item: CoachingRecord) => {
    setEditingId(item.id);
    setNextCode(item.code);
    setForm({
      student_id: item.student_id,
      coaching_date: String(item.coaching_date).slice(0, 10),
      title: item.title,
      action_taken: item.action_taken,
      follow_up_plan: item.follow_up_plan,
      evaluation_date: item.evaluation_date ? String(item.evaluation_date).slice(0, 10) : '',
      status: item.status,
      evaluation_notes: item.evaluation_notes || '',
      is_shared_with_student: item.is_shared_with_student,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.student_id || !form.title.trim() || !form.action_taken.trim() || !form.follow_up_plan.trim()) {
      showToast('Validasi gagal', 'warning', 'Siswa, judul, tindakan pembinaan, dan rencana tindak lanjut wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiPatch('/api/coaching', { ...form, id: editingId });
      } else {
        await apiPost('/api/coaching', form);
      }

      invalidateCache(['dashboard:']);
      showToast(editingId ? 'Pembinaan diperbarui' : 'Catatan pembinaan disimpan', 'success');
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal menyimpan catatan pembinaan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/coaching?id=${deleteTarget.id}`);
      invalidateCache(['dashboard:']);
      showToast('Data pembinaan dihapus', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal menghapus pembinaan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">Pembinaan & Tindak Lanjut Siswa</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Catat tindakan pembinaan, rencana tindak lanjut, jadwal evaluasi, dan cetak Berita Acara Pembinaan PDF.
          </p>
        </div>
        {isGuruBk && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pembinaan</span>
          </button>
        )}
      </section>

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
            placeholder="Cari kode pembinaan atau judul tindakan..."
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
            <option value="direncanakan">Direncanakan</option>
            <option value="berjalan">Berjalan</option>
            <option value="evaluasi">Evaluasi</option>
            <option value="selesai">Selesai</option>
          </select>
        </div>
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat data pembinaan...</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="w-6 h-6" />}
            title="Belum ada catatan pembinaan"
            description="Catatan tindakan pembinaan siswa dan jadwal evaluasinya akan tampil di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">Kode & Tanggal</th>
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Pembinaan & Tindak Lanjut</th>
                  <th className="py-3 px-4">Evaluasi</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {rows.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container-low/70">
                    <td className="py-3 px-4 align-top">
                      <span className="font-mono text-mono-sm text-primary block">{item.code}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {formatDateId(item.coaching_date)}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="font-title text-title-md text-on-surface">{item.student?.full_name}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {item.student?.class_info?.name || '-'}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top max-w-sm">
                      <p className="font-title text-title-md text-on-surface">{item.title}</p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{item.action_taken}</p>
                      <p className="font-body text-body-sm text-primary mt-1">Tindak lanjut: {item.follow_up_plan}</p>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="font-body text-body-sm text-on-surface">
                        {item.evaluation_date ? formatDateId(item.evaluation_date) : 'Belum dijadwalkan'}
                      </p>
                      {item.evaluation_notes && (
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{item.evaluation_notes}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => exportCoachingSummonsPdf(item, schoolSettings, profile?.full_name || 'Guru BK')}
                          title="Cetak Berita Acara / Surat Panggilan PDF"
                          className="p-2 rounded-sm bg-primary-container text-primary hover:bg-blue-200"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {isGuruBk && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              title="Edit Pembinaan"
                              className="p-2 rounded-sm bg-secondary text-on-secondary hover:bg-secondary-hover"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus"
                              className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />
      </section>

      {/* Modal Add/Edit */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Pembinaan (${nextCode})` : 'Catat Pembinaan Siswa'}
        subtitle={nextCode ? `Nomor Dokumen: ${nextCode}` : undefined}
        size="lg"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Siswa *</label>
            <select
              required
              value={form.student_id}
              onChange={(e) => setForm({ ...form, student_id: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.nis}) — {s.class_info?.name || '-'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tanggal Pembinaan *</label>
            <input
              type="date"
              required
              value={form.coaching_date}
              onChange={(e) => setForm({ ...form, coaching_date: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Jadwal Evaluasi</label>
            <input
              type="date"
              value={form.evaluation_date}
              onChange={(e) => setForm({ ...form, evaluation_date: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Judul / Fokus Pembinaan *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Pembinaan Kedisiplinan Kehadiran"
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Tindakan Pembinaan yang Dilakukan *</label>
            <textarea
              required
              rows={2}
              value={form.action_taken}
              onChange={(e) => setForm({ ...form, action_taken: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Rencana Tindak Lanjut *</label>
            <textarea
              required
              rows={2}
              value={form.follow_up_plan}
              onChange={(e) => setForm({ ...form, follow_up_plan: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Status Penyelesaian</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as CoachingStatus })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="direncanakan">Direncanakan</option>
              <option value="berjalan">Berjalan</option>
              <option value="evaluasi">Evaluasi</option>
              <option value="selesai">Selesai</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 font-body text-body-md">
              <input
                type="checkbox"
                checked={form.is_shared_with_student}
                onChange={(e) => setForm({ ...form, is_shared_with_student: e.target.checked })}
                className="rounded border-outline text-sidebar-active"
              />
              <span>Tampilkan ringkasan di Portal Siswa</span>
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Catatan Hasil Evaluasi</label>
            <textarea
              rows={2}
              value={form.evaluation_notes}
              onChange={(e) => setForm({ ...form, evaluation_notes: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
              <span>Simpan Pembinaan</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Catatan Pembinaan"
        message={`Hapus catatan pembinaan ${deleteTarget?.code} untuk ${deleteTarget?.student?.full_name}?`}
      />
    </div>
  );
}
