import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Loader2, Lock, Plus, Search, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { getCached, invalidateCache, setCached, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { CounselingSession, Student, StudentSharedRecord } from '../types/database';

const PAGE_SIZE = 10;
const SERVICE_TYPES: CounselingSession['service_type'][] = [
  'Konseling Individu',
  'Konseling Kelompok',
  'Bimbingan Klasikal',
  'Konsultasi Akademik',
  'Bimbingan Karir',
  'Sosial-Pribadi',
];

export function CounselingPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'sessions' | 'shared'>('sessions');
  const [sessions, setSessions] = useState<CounselingSession[]>([]);
  const [sharedRecords, setSharedRecords] = useState<StudentSharedRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextCodePreview, setNextCodePreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    student_id: '',
    session_date: new Date().toISOString().slice(0, 10),
    service_type: 'Konseling Individu' as CounselingSession['service_type'],
    topic: '',
    confidential_notes: '',
    counseling_result: '',
    accompaniment_plan: '',
  });

  // Shared record modal for Portal Siswa
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareForm, setShareForm] = useState({
    student_id: '',
    source_type: 'perkembangan' as 'layanan' | 'perkembangan',
    record_date: new Date().toISOString().slice(0, 10),
    title: '',
    shared_summary: '',
    is_approved: true,
  });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'session' | 'shared'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStudents = useCallback(async () => {
    const cached = getCached<Student[]>('students:select-list');
    if (cached) {
      setStudents(cached);
      return;
    }
    const res = await apiGet<{ rows: Student[] }>('/api/students?mode=select');
    const list = res.rows || [];
    setCached('students:select-list', list);
    setStudents(list);
  }, []);

  const loadData = useCallback(async () => {
    if (profile?.role !== 'guru_bk') return;
    setLoading(true);
    try {
      if (tab === 'sessions') {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(PAGE_SIZE),
          search,
          service_type: serviceFilter,
        });
        const res = await apiGet<{ rows: CounselingSession[]; count: number }>(`/api/counseling?${qs.toString()}`);
        setSessions(res.rows || []);
        setTotalCount(res.count || 0);
      } else {
        const res = await apiGet<{ rows: StudentSharedRecord[] }>('/api/counseling?type=shared');
        setSharedRecords(res.rows || []);
      }
    } catch (err) {
      showToast('Gagal memuat data konseling', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [profile?.role, tab, page, search, serviceFilter, showToast]);

  useEffect(() => {
    loadStudents();
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadStudents, loadData]);

  if (profile?.role !== 'guru_bk') {
    return (
      <div className="bg-surface-elevated border border-error/30 rounded-md p-8 text-center">
        <Lock className="w-10 h-10 text-error mx-auto mb-3" />
        <h2 className="font-headline text-headline-md text-on-surface">Akses Terbatas — Khusus Guru BK</h2>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Catatan konseling bersifat rahasia dan dilindungi kebijakan Row Level Security (RLS).
        </p>
      </div>
    );
  }

  const openCreate = async () => {
    setEditingId(null);
    setForm({
      student_id: students[0]?.id || '',
      session_date: new Date().toISOString().slice(0, 10),
      service_type: 'Konseling Individu',
      topic: '',
      confidential_notes: '',
      counseling_result: '',
      accompaniment_plan: '',
    });
    setModalOpen(true);
    try {
      const res = await apiGet<{ code: string }>('/api/counseling?preview_code=1');
      if (res.code) setNextCodePreview(res.code);
    } catch {
      // Ignore code preview error
    }
  };

  const openEdit = (item: CounselingSession) => {
    setEditingId(item.id);
    setNextCodePreview(item.code);
    setForm({
      student_id: item.student_id,
      session_date: String(item.session_date).slice(0, 10),
      service_type: item.service_type,
      topic: item.topic,
      confidential_notes: item.confidential_notes,
      counseling_result: item.counseling_result,
      accompaniment_plan: item.accompaniment_plan || '',
    });
    setModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.student_id || !form.topic.trim() || !form.confidential_notes.trim() || !form.counseling_result.trim()) {
      showToast('Validasi gagal', 'warning', 'Siswa, topik, catatan rahasia, dan hasil konseling wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiPatch('/api/counseling', { ...form, id: editingId });
      } else {
        await apiPost('/api/counseling', form);
      }

      invalidateCache(['dashboard:']);
      showToast(editingId ? 'Catatan konseling diperbarui' : 'Catatan konseling rahasia disimpan', 'success');
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal menyimpan catatan konseling', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareForm.student_id || !shareForm.title.trim() || !shareForm.shared_summary.trim()) {
      showToast('Validasi gagal', 'warning', 'Lengkapi siswa, judul, dan ringkasan yang aman dibagikan.');
      return;
    }

    setSaving(true);
    try {
      await apiPost('/api/counseling?type=shared', shareForm);
      invalidateCache(['dashboard:']);
      showToast('Ringkasan untuk Portal Siswa disimpan', 'success');
      setShareModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal menyimpan ringkasan portal siswa', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url =
        deleteTarget.type === 'session'
          ? `/api/counseling?id=${deleteTarget.id}`
          : `/api/counseling?type=shared&id=${deleteTarget.id}`;
      await apiDelete(url);
      invalidateCache(['dashboard:']);
      showToast('Catatan dihapus', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal menghapus catatan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Privacy Header Banner */}
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-headline-md text-primary">Catatan Konseling Rahasia</h2>
              <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                PRIVAT • KHUSUS BK
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Seluruh catatan sesi konseling hanya dapat diakses Guru BK. Gunakan tab Ringkasan Portal Siswa untuk membagikan perkembangan yang aman bagi siswa.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShareForm({
                student_id: students[0]?.id || '',
                source_type: 'perkembangan',
                record_date: new Date().toISOString().slice(0, 10),
                title: '',
                shared_summary: '',
                is_approved: true,
              });
              setShareModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-sm bg-secondary text-primary font-label text-label-md hover:bg-secondary-hover"
          >
            <Sparkles className="w-4 h-4" />
            <span>Bagikan ke Portal Siswa</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Sesi Konseling</span>
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-outline-variant">
        <button
          type="button"
          onClick={() => setTab('sessions')}
          className={`px-4 py-2.5 font-label text-label-md border-b-2 transition-colors ${
            tab === 'sessions'
              ? 'border-sidebar-active text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Catatan Sesi Rahasia
        </button>
        <button
          type="button"
          onClick={() => setTab('shared')}
          className={`px-4 py-2.5 font-label text-label-md border-b-2 transition-colors ${
            tab === 'shared'
              ? 'border-sidebar-active text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Ringkasan Dibagikan ke Portal Siswa
        </button>
      </div>

      {tab === 'sessions' ? (
        <>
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
                placeholder="Cari kode sesi atau topik pembahasan..."
                className="w-full pl-10 pr-4 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
            <div className="sm:col-span-4">
              <select
                value={serviceFilter}
                onChange={(e) => {
                  setServiceFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="">Semua Jenis Layanan</option>
                {SERVICE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
                Memuat catatan konseling...
              </div>
            ) : sessions.length === 0 ? (
              <EmptyState
                icon={<Lock className="w-6 h-6" />}
                title="Belum ada catatan konseling"
                description="Catat sesi konseling siswa secara aman. Data ini tidak dapat diakses oleh peran selain Guru BK."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse responsive-table">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                      <th className="py-3 px-4">Kode & Tanggal</th>
                      <th className="py-3 px-4">Siswa</th>
                      <th className="py-3 px-4">Layanan & Topik</th>
                      <th className="py-3 px-4">Hasil & Rencana</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {sessions.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-container-low/70">
                        <td className="py-3 px-4 align-top">
                          <span className="font-mono text-mono-sm text-primary block">{item.code}</span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {formatDateId(item.session_date)}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="font-title text-title-md text-on-surface">{item.student?.full_name}</p>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {item.student?.class_info?.name || '-'} • {item.student?.nis}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-secondary text-primary font-label text-label-sm mb-1">
                            {item.service_type}
                          </span>
                          <p className="font-title text-title-md text-on-surface">{item.topic}</p>
                        </td>
                        <td className="py-3 px-4 align-top max-w-sm">
                          <p className="font-body text-body-sm text-on-surface">{item.counseling_result}</p>
                          {item.accompaniment_plan && (
                            <p className="font-body text-body-sm text-on-surface-variant mt-1">
                              Rencana: {item.accompaniment_plan}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-2 rounded-sm bg-secondary text-on-secondary hover:bg-secondary-hover"
                              title="Edit Catatan"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'session', id: item.id, label: item.code })}
                              className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                              title="Hapus Catatan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
        </>
      ) : (
        <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat data...</div>
          ) : sharedRecords.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Belum ada ringkasan dibagikan"
              description="Klik 'Bagikan ke Portal Siswa' untuk menampilkan perkembangan positif atau ringkasan layanan yang disetujui Guru BK."
            />
          ) : (
            <div className="divide-y divide-outline-variant">
              {sharedRecords.map((rec) => (
                <div key={rec.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-secondary text-primary font-label text-label-sm uppercase">
                        {rec.source_type}
                      </span>
                      <span className="font-title text-title-md text-on-surface">{rec.title}</span>
                    </div>
                    <p className="font-body text-body-sm text-primary mt-1">
                      {rec.student?.full_name} ({rec.student?.class_info?.name || '-'}) • {formatDateId(rec.record_date)}
                    </p>
                    <p className="font-body text-body-md text-on-surface-variant mt-1">{rec.shared_summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'shared', id: rec.id, label: rec.title })}
                    className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200 self-end sm:self-center"
                    title="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Counseling Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Catatan Konseling (${nextCodePreview})` : 'Catat Sesi Konseling Rahasia'}
        subtitle={nextCodePreview ? `Kode Otomatis: ${nextCodePreview}` : undefined}
        size="lg"
      >
        <form onSubmit={handleSaveSession} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <label className="block font-label text-label-md mb-1">Tanggal Sesi *</label>
            <input
              type="date"
              required
              value={form.session_date}
              onChange={(e) => setForm({ ...form, session_date: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Jenis Layanan *</label>
            <select
              value={form.service_type}
              onChange={(e) => setForm({ ...form, service_type: e.target.value as CounselingSession['service_type'] })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              {SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Topik Pembahasan *</label>
            <input
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="Ringkasan topik utama sesi"
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Catatan Konseling Rahasia (Privat BK) *</label>
            <textarea
              required
              rows={3}
              value={form.confidential_notes}
              onChange={(e) => setForm({ ...form, confidential_notes: e.target.value })}
              placeholder="Detail asesmen, latar belakang, dan observasi rahasia..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Hasil Konseling *</label>
            <textarea
              required
              rows={2}
              value={form.counseling_result}
              onChange={(e) => setForm({ ...form, counseling_result: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Rencana Pendampingan</label>
            <textarea
              rows={2}
              value={form.accompaniment_plan}
              onChange={(e) => setForm({ ...form, accompaniment_plan: e.target.value })}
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
              <span>Simpan Catatan Rahasia</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Share to Portal Siswa Modal */}
      <Modal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title="Bagikan Perkembangan / Layanan ke Portal Siswa"
        subtitle="Hanya ringkasan ini yang akan terlihat oleh siswa bersangkutan."
      >
        <form onSubmit={handleSaveShare} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Siswa *</label>
            <select
              required
              value={shareForm.student_id}
              onChange={(e) => setShareForm({ ...shareForm, student_id: e.target.value })}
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Jenis Catatan</label>
              <select
                value={shareForm.source_type}
                onChange={(e) => setShareForm({ ...shareForm, source_type: e.target.value as 'layanan' | 'perkembangan' })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="perkembangan">Perkembangan Pribadi</option>
                <option value="layanan">Riwayat Layanan</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={shareForm.record_date}
                onChange={(e) => setShareForm({ ...shareForm, record_date: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Judul Ringkasan *</label>
            <input
              required
              value={shareForm.title}
              onChange={(e) => setShareForm({ ...shareForm, title: e.target.value })}
              placeholder="Contoh: Evaluasi Fokus Belajar Semester Ganjil"
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Pesan / Ringkasan yang Dibagikan *</label>
            <textarea
              required
              rows={3}
              value={shareForm.shared_summary}
              onChange={(e) => setShareForm({ ...shareForm, shared_summary: e.target.value })}
              placeholder="Tulis pesan positif atau saran tindak lanjut yang aman dibaca siswa..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setShareModalOpen(false)}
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
              <span>Terbitkan ke Portal Siswa</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Catatan"
        message={`Hapus catatan "${deleteTarget?.label}" secara permanen?`}
      />
    </div>
  );
}
