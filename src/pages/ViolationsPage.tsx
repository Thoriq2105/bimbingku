import React, { useCallback, useEffect, useState } from 'react';
import { Check, ClipboardList, Loader2, Plus, Search, Trash2, X } from 'lucide-react';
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
import type {
  Student,
  Violation,
  ViolationCategory,
  ViolationVerificationStatus,
} from '../types/database';

const PAGE_SIZE = 10;

export function ViolationsPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const isGuruBk = profile?.role === 'guru_bk';
  const canCreate = ['guru_bk', 'wali_kelas', 'admin'].includes(profile?.role || '');
  const canDelete = ['guru_bk', 'admin'].includes(profile?.role || '');

  const [rows, setRows] = useState<Violation[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [categories, setCategories] = useState<ViolationCategory[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [nextCode, setNextCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    student_id: '',
    category_id: '',
    incident_date: new Date().toISOString().slice(0, 10),
    description: '',
    verify_immediately: false,
  });

  const [verifyTarget, setVerifyTarget] = useState<Violation | null>(null);
  const [verifyForm, setVerifyForm] = useState({
    verification_status: 'terverifikasi' as ViolationVerificationStatus,
    verification_notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<Violation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMeta = useCallback(async () => {
    const [schoolRes, stuRes] = await Promise.all([
      apiGet<{ categories: ViolationCategory[] }>('/api/school'),
      canCreate ? apiGet<{ rows: Student[] }>('/api/students?mode=select') : Promise.resolve({ rows: [] }),
    ]);

    setCategories((schoolRes.categories || []).filter((c) => c.is_active));
    setStudents(stuRes.rows || []);
  }, [canCreate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        search,
        status: statusFilter,
      });
      const res = await apiGet<{ rows: Violation[]; count: number }>(`/api/violations?${qs.toString()}`);
      setRows(res.rows || []);
      setTotalCount(res.count || 0);
    } catch (err) {
      showToast('Gagal memuat catatan pelanggaran', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadMeta();
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadMeta, loadData]);

  const openCreate = async () => {
    setForm({
      student_id: students[0]?.id || '',
      category_id: categories[0]?.id || '',
      incident_date: new Date().toISOString().slice(0, 10),
      description: '',
      verify_immediately: isGuruBk,
    });
    setModalOpen(true);
    try {
      const res = await apiGet<{ code: string }>('/api/violations?preview_code=1');
      if (res.code) setNextCode(res.code);
    } catch {
      // Ignore code preview error
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.student_id || !form.category_id || !form.description.trim()) {
      showToast('Validasi gagal', 'warning', 'Siswa, kategori pelanggaran, dan deskripsi wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await apiPost('/api/violations', form);

      invalidateCache(['dashboard:']);
      showToast(
        'Pelanggaran dicatat',
        'success',
        'Sistem otomatis mengecek ambang batas pelanggaran (≥ 3x) pada periode aktif.'
      );
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal mencatat pelanggaran', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget || !profile) return;

    setSaving(true);
    try {
      await apiPatch('/api/violations', {
        id: verifyTarget.id,
        verification_status: verifyForm.verification_status,
        verification_notes: verifyForm.verification_notes,
      });

      invalidateCache(['dashboard:']);
      showToast('Status verifikasi pelanggaran diperbarui', 'success');
      setVerifyTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal memverifikasi catatan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/violations?id=${deleteTarget.id}`);
      invalidateCache(['dashboard:']);
      showToast('Catatan pelanggaran dihapus', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal menghapus pelanggaran', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">
            {profile?.role === 'siswa' ? 'Riwayat Pelanggaran Pribadi' : 'Pencatatan & Verifikasi Pelanggaran'}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            {profile?.role === 'siswa'
              ? 'Pantau catatan kedisiplinan pribadi Anda dan status verifikasinya.'
              : 'Setiap catatan pelanggaran otomatis dihitung sistem untuk memicu notifikasi BK bila mencapai ambang batas periode.'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Pelanggaran</span>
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
            placeholder="Cari kode atau deskripsi kejadian..."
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
            <option value="">Semua Status Verifikasi</option>
            <option value="menunggu">Menunggu Verifikasi</option>
            <option value="terverifikasi">Terverifikasi</option>
            <option value="ditolak">Ditolak</option>
          </select>
        </div>
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat data...</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-6 h-6" />}
            title="Belum ada catatan pelanggaran"
            description="Catatan pelanggaran siswa akan muncul di sini beserta status verifikasi Guru BK."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">Kode & Tanggal</th>
                  {profile?.role !== 'siswa' && <th className="py-3 px-4">Siswa</th>}
                  <th className="py-3 px-4">Kategori & Deskripsi</th>
                  <th className="py-3 px-4">Pencatat</th>
                  <th className="py-3 px-4">Verifikasi</th>
                  {(isGuruBk || canDelete) && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {rows.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container-low/70">
                    <td className="py-3 px-4 align-top">
                      <span className="font-mono text-mono-sm text-primary block">{item.code}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {formatDateId(item.incident_date)}
                      </span>
                    </td>
                    {profile?.role !== 'siswa' && (
                      <td className="py-3 px-4 align-top">
                        <p className="font-title text-title-md text-on-surface">{item.student?.full_name}</p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {item.student?.class_info?.name || '-'}
                        </p>
                      </td>
                    )}
                    <td className="py-3 px-4 align-top max-w-sm">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-title text-title-md text-on-surface">{item.category?.name}</span>
                        {item.category?.severity && <StatusBadge status={item.category.severity} />}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">{item.description}</p>
                    </td>
                    <td className="py-3 px-4 align-top font-body text-body-sm text-on-surface-variant">
                      {item.recorder?.full_name || '-'}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusBadge status={item.verification_status} />
                      {item.verification_notes && (
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">{item.verification_notes}</p>
                      )}
                    </td>
                    {(isGuruBk || canDelete) && (
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isGuruBk && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyTarget(item);
                                  setVerifyForm({
                                    verification_status: 'terverifikasi',
                                    verification_notes: item.verification_notes || '',
                                  });
                                }}
                                title="Verifikasi Catatan"
                                className="p-2 rounded-sm bg-success-container text-on-success-container hover:bg-green-200"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyTarget(item);
                                  setVerifyForm({
                                    verification_status: 'ditolak',
                                    verification_notes: item.verification_notes || '',
                                  });
                                }}
                                title="Tolak Catatan"
                                className="p-2 rounded-sm bg-warning-container text-on-warning-container hover:bg-amber-200"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus"
                              className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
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

      {/* Create Violation Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Pelanggaran Siswa"
        subtitle={nextCode ? `Kode Otomatis: ${nextCode}` : undefined}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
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
            <label className="block font-label text-label-md mb-1">Kategori Pelanggaran *</label>
            <select
              required
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="">-- Pilih Kategori --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.severity})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tanggal Kejadian *</label>
            <input
              type="date"
              required
              value={form.incident_date}
              onChange={(e) => setForm({ ...form, incident_date: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Deskripsi Kejadian *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Jelaskan kronologi singkat pelanggaran..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          {isGuruBk && (
            <label className="flex items-center gap-2 font-body text-body-md">
              <input
                type="checkbox"
                checked={form.verify_immediately}
                onChange={(e) => setForm({ ...form, verify_immediately: e.target.checked })}
                className="rounded border-outline text-sidebar-active"
              />
              <span>Langsung tandai terverifikasi oleh Guru BK</span>
            </label>
          )}
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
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
              <span>Simpan Pelanggaran</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify Modal */}
      <Modal
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title={`Verifikasi Catatan ${verifyTarget?.code || ''}`}
        subtitle={verifyTarget?.student?.full_name}
      >
        <form onSubmit={handleVerifySubmit} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Status Verifikasi</label>
            <select
              value={verifyForm.verification_status}
              onChange={(e) =>
                setVerifyForm({ ...verifyForm, verification_status: e.target.value as ViolationVerificationStatus })
              }
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="terverifikasi">Terverifikasi (Sah)</option>
              <option value="ditolak">Ditolak (Tidak Dihitung)</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Catatan Verifikasi Guru BK</label>
            <textarea
              rows={3}
              value={verifyForm.verification_notes}
              onChange={(e) => setVerifyForm({ ...verifyForm, verification_notes: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setVerifyTarget(null)}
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
              <span>Simpan Verifikasi</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Catatan Pelanggaran"
        message={`Hapus catatan pelanggaran ${deleteTarget?.code} milik ${deleteTarget?.student?.full_name}?`}
      />
    </div>
  );
}
