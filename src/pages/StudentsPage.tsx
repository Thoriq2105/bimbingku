import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { PaginationBar } from '../components/ui/PaginationBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { getCached, invalidateCache, setCached, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { CoachingRecord, CounselingSession, SchoolClass, Student, Violation } from '../types/database';
import {
  downloadStudentTemplateXlsx,
  parseStudentImportFile,
  type ParsedStudentRow,
} from '../utils/studentImport';

const PAGE_SIZE = 10;

const EMPTY_FORM = {
  nis: '',
  nisn: '',
  full_name: '',
  gender: 'L' as 'L' | 'P',
  class_id: '',
  birth_place: '',
  birth_date: '',
  phone: '',
  address: '',
  guardian_name: '',
  guardian_phone: '',
  status: 'aktif' as Student['status'],
};

export function StudentsPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const canEdit = profile?.role === 'admin' || profile?.role === 'guru_bk';

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('aktif');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [createAccounts, setCreateAccounts] = useState(false);
  const [importing, setImporting] = useState(false);

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [detailHistory, setDetailHistory] = useState<{
    counseling: CounselingSession[];
    coaching: CoachingRecord[];
    violations: Violation[];
  }>({ counseling: [], coaching: [], violations: [] });
  const [detailLoading, setDetailLoading] = useState(false);

  const loadClasses = useCallback(async () => {
    const cached = getCached<SchoolClass[]>('classes:all');
    if (cached) {
      setClasses(cached);
      return;
    }
    const res = await apiGet<{ classes: SchoolClass[] }>('/api/classes');
    const list = res.classes || [];
    setCached('classes:all', list);
    setClasses(list);
  }, []);

  const loadStudents = useCallback(async () => {
    const cacheKey = `students:${page}:${search}:${classFilter}:${statusFilter}`;
    const cached = getCached<{ rows: Student[]; count: number }>(cacheKey, 2 * 60 * 1000);
    if (cached) {
      setStudents(cached.rows);
      setTotalCount(cached.count);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        search,
        class_id: classFilter,
        status: statusFilter,
      });
      const result = await apiGet<{ rows: Student[]; count: number }>(`/api/students?${qs.toString()}`);
      setCached(cacheKey, result);
      setStudents(result.rows || []);
      setTotalCount(result.count || 0);
    } catch (err) {
      showToast('Gagal memuat data siswa', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, classFilter, statusFilter, showToast]);

  useEffect(() => {
    loadClasses();
    loadStudents();
    return subscribeCacheInvalidation(() => {
      loadClasses();
      loadStudents();
    });
  }, [loadClasses, loadStudents]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, class_id: classes[0]?.id || '' });
    setModalOpen(true);
  };

  const openEdit = (stu: Student) => {
    setEditingId(stu.id);
    setForm({
      nis: stu.nis,
      nisn: stu.nisn || '',
      full_name: stu.full_name,
      gender: stu.gender,
      class_id: stu.class_id,
      birth_place: stu.birth_place || '',
      birth_date: stu.birth_date ? String(stu.birth_date).slice(0, 10) : '',
      phone: stu.phone || '',
      address: stu.address || '',
      guardian_name: stu.guardian_name || '',
      guardian_phone: stu.guardian_phone || '',
      status: stu.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nis.trim() || !form.full_name.trim() || !form.class_id) {
      showToast('Validasi gagal', 'warning', 'NIS, Nama Lengkap, dan Kelas wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiPatch('/api/students', { ...form, id: editingId });
      } else {
        await apiPost('/api/students', form);
      }

      invalidateCache(['students:', 'dashboard:']);
      showToast(editingId ? 'Data siswa diperbarui' : 'Siswa baru ditambahkan', 'success');
      setModalOpen(false);
    } catch (err) {
      showToast('Gagal menyimpan data siswa', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/students?id=${deleteTarget.id}`);
      invalidateCache(['students:', 'dashboard:']);
      showToast('Data siswa dihapus', 'success', deleteTarget.full_name);
      setDeleteTarget(null);
    } catch (err) {
      showToast('Gagal menghapus siswa', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const openDetail = async (stu: Student) => {
    setDetailStudent(stu);
    setDetailLoading(true);
    try {
      const res = await apiGet<{
        counseling: CounselingSession[];
        coaching: CoachingRecord[];
        violations: Violation[];
      }>(`/api/students?id=${stu.id}`);
      setDetailHistory(res);
    } catch (err) {
      showToast('Gagal memuat riwayat siswa', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseStudentImportFile(file, classes);
      setParsedRows(rows);
    } catch {
      showToast('Gagal membaca file', 'error', 'Pastikan format file adalah .xlsx atau .csv yang valid.');
    }
  };

  const handleExecuteImport = async () => {
    const validRows = parsedRows.filter((r) => !r.error);
    if (validRows.length === 0) {
      showToast('Tidak ada baris valid untuk diimpor', 'warning');
      return;
    }

    setImporting(true);
    try {
      const json = await apiPost<{ insertedCount: number; createdClassesCount?: number; failedCount: number }>(
        '/api/admin/import-students',
        {
          rows: validRows,
          create_accounts: createAccounts && profile?.role === 'admin',
        }
      );
      const classNote = json.createdClassesCount ? ` (${json.createdClassesCount} kelas baru dibuat otomatis)` : '';
      showToast(
        'Impor siswa selesai',
        'success',
        `${json.insertedCount} siswa disimpan${classNote}${json.failedCount ? `, ${json.failedCount} gagal` : ''}.`
      );
      invalidateCache(['students:', 'classes:', 'dashboard:']);
      setImportOpen(false);
      setParsedRows([]);
    } catch (err) {
      showToast('Impor gagal', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">
            {profile?.role === 'wali_kelas' ? 'Daftar Siswa Kelas Binaan' : 'Data Siswa & Identitas'}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Kelola identitas, kontak wali, penempatan kelas, dan riwayat layanan per siswa.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setParsedRows([]);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md hover:bg-secondary-hover transition-colors duration-state-change"
            >
              <Upload className="w-4 h-4" />
              <span>Impor Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm transition-colors duration-state-change"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        )}
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-4 shadow-sm grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama siswa, NIS, atau NISN..."
            className="w-full pl-10 pr-4 py-2 rounded-sm border border-outline bg-surface text-body-md focus:border-sidebar-active focus:ring-1 focus:ring-sidebar-active"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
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
        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
          >
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="lulus">Lulus</option>
            <option value="pindah">Pindah</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat data siswa...</div>
        ) : students.length === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="Belum ada data siswa"
            description="Tambahkan siswa secara manual atau gunakan fitur impor Excel/CSV untuk memulai."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">NIS / NISN</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Kontak & Wali</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {students.map((stu) => (
                  <tr key={stu.id} className="hover:bg-surface-container-low/70 transition-colors duration-state-change">
                    <td className="py-3 px-4 align-top">
                      <span className="font-mono text-mono-sm text-primary block">{stu.nis}</span>
                      {stu.nisn && <span className="font-mono text-mono-sm text-on-surface-variant">{stu.nisn}</span>}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="font-title text-title-md text-on-surface">{stu.full_name}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {stu.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top font-body text-body-md text-on-surface">
                      {stu.class_info?.name || '-'}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="font-body text-body-sm text-on-surface">{stu.phone || '-'}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Wali: {stu.guardian_name || '-'} {stu.guardian_phone ? `(${stu.guardian_phone})` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusBadge status={stu.status} />
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(stu)}
                          title="Lihat Detail & Riwayat"
                          className="p-2 rounded-sm bg-secondary text-primary hover:bg-secondary-hover"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(stu)}
                              title="Edit Siswa"
                              className="p-2 rounded-sm bg-secondary text-on-secondary hover:bg-secondary-hover"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(stu)}
                              title="Hapus Siswa"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        size="lg"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">NIS *</label>
            <input
              required
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md font-mono"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">NISN</label>
            <input
              value={form.nisn}
              onChange={(e) => setForm({ ...form, nisn: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Nama Lengkap *</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Jenis Kelamin *</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value as 'L' | 'P' })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Kelas *</label>
            <select
              required
              value={form.class_id}
              onChange={(e) => setForm({ ...form, class_id: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="">-- Pilih Kelas --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tempat Lahir</label>
            <input
              value={form.birth_place}
              onChange={(e) => setForm({ ...form, birth_place: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tanggal Lahir</label>
            <input
              type="date"
              value={form.birth_date}
              onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">No. HP Siswa</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as Student['status'] })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="aktif">Aktif</option>
              <option value="lulus">Lulus</option>
              <option value="pindah">Pindah</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Nama Orang Tua / Wali</label>
            <input
              value={form.guardian_name}
              onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Kontak Orang Tua / Wali</label>
            <input
              value={form.guardian_phone}
              onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Alamat</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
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
              <span>{saving ? 'Menyimpan...' : 'Simpan Data Siswa'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Data Siswa (Excel / CSV)"
        subtitle="Nama kelas bebas sesuai format sekolah Anda (kelas baru akan dibuat otomatis)."
        size="xl"
      >
        <div className="flex flex-col gap-4">
          <div className="p-4 rounded-sm bg-surface-container-low border border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-5 h-5 text-sidebar-active shrink-0" />
              <p className="font-body text-body-sm text-on-surface">
                Gunakan template Excel untuk memastikan kolom <code className="font-mono">nis</code>,{' '}
                <code className="font-mono">full_name</code>, dan <code className="font-mono">class_name</code> sesuai.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadStudentTemplateXlsx(classes)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-elevated border border-outline text-primary font-label text-label-md hover:bg-secondary shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Template</span>
            </button>
          </div>

          <div>
            <label className="block font-label text-label-md mb-1.5">Pilih File (.xlsx, .xls, atau .csv)</label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="block w-full text-body-sm text-on-surface file:mr-4 file:py-2 file:px-4 file:rounded-sm file:border-0 file:font-label file:text-label-md file:bg-secondary file:text-primary hover:file:bg-secondary-hover"
            />
          </div>

          {profile?.role === 'admin' && (
            <label className="flex items-center gap-2 font-body text-body-md text-on-surface">
              <input
                type="checkbox"
                checked={createAccounts}
                onChange={(e) => setCreateAccounts(e.target.checked)}
                className="rounded border-outline text-sidebar-active"
              />
              <span>Sekaligus buatkan akun login Siswa (memakai kolom email & password/NIS)</span>
            </label>
          )}

          {parsedRows.length > 0 && (
            <div className="border border-outline-variant rounded-sm overflow-hidden">
              <div className="px-3 py-2 bg-surface-container-low font-label text-label-md flex justify-between">
                <span>Pratinjau Data ({parsedRows.length} baris)</span>
                <span className="text-success">
                  Valid: {parsedRows.filter((r) => !r.error).length} | Bermasalah:{' '}
                  <span className="text-error">{parsedRows.filter((r) => r.error).length}</span>
                </span>
              </div>
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-left text-body-sm">
                  <thead className="bg-surface border-b border-outline-variant">
                    <tr>
                      <th className="p-2">Baris</th>
                      <th className="p-2">NIS</th>
                      <th className="p-2">Nama</th>
                      <th className="p-2">Kelas</th>
                      <th className="p-2">Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {parsedRows.map((row) => (
                      <tr key={row.rowIndex}>
                        <td className="p-2">{row.rowIndex}</td>
                        <td className="p-2 font-mono">{row.nis || '-'}</td>
                        <td className="p-2">{row.full_name || '-'}</td>
                        <td className="p-2">{row.class_name || '-'}</td>
                        <td className="p-2">
                          {row.error ? (
                            <span className="text-error font-semibold">{row.error}</span>
                          ) : row.isNewClass ? (
                            <span className="text-sidebar-active font-semibold">
                              Siap Impor (Kelas baru dibuat otomatis)
                            </span>
                          ) : (
                            <span className="text-success font-semibold">Siap Impor</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={importing || parsedRows.filter((r) => !r.error).length === 0}
              onClick={handleExecuteImport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-50"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{importing ? 'Mengimpor...' : 'Simpan Data Valid'}</span>
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detailStudent)}
        onClose={() => setDetailStudent(null)}
        title={detailStudent ? `Profil & Riwayat: ${detailStudent.full_name}` : ''}
        subtitle={
          detailStudent ? `NIS: ${detailStudent.nis} • Kelas ${detailStudent.class_info?.name || '-'}` : undefined
        }
        size="lg"
      >
        {detailLoading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-variant">Memuat riwayat siswa...</p>
        ) : (
          <div className="flex flex-col gap-5">
            {profile?.role === 'guru_bk' && (
              <div>
                <h4 className="font-title text-title-md text-primary mb-2">
                  Riwayat Konseling Rahasia ({detailHistory.counseling.length})
                </h4>
                {detailHistory.counseling.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">Belum ada catatan sesi konseling.</p>
                ) : (
                  <div className="space-y-2">
                    {detailHistory.counseling.map((s) => (
                      <div key={s.id} className="p-3 rounded-sm bg-surface-container-low border border-outline-variant">
                        <div className="flex justify-between">
                          <span className="font-title text-title-md">{s.topic}</span>
                          <span className="font-mono text-mono-sm text-primary">{s.code}</span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">
                          {formatDateId(s.session_date)} • {s.service_type}
                        </p>
                        <p className="font-body text-body-sm mt-1">{s.counseling_result}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <h4 className="font-title text-title-md text-primary mb-2">
                Riwayat Pembinaan ({detailHistory.coaching.length})
              </h4>
              {detailHistory.coaching.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">Belum ada riwayat pembinaan.</p>
              ) : (
                <div className="space-y-2">
                  {detailHistory.coaching.map((c) => (
                    <div key={c.id} className="p-3 rounded-sm bg-surface-container-low border border-outline-variant">
                      <div className="flex justify-between gap-2">
                        <span className="font-title text-title-md">{c.title}</span>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        {formatDateId(c.coaching_date)} • {c.action_taken}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-title text-title-md text-primary mb-2">
                Riwayat Pelanggaran ({detailHistory.violations.length})
              </h4>
              {detailHistory.violations.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">Belum ada catatan pelanggaran.</p>
              ) : (
                <div className="space-y-2">
                  {detailHistory.violations.map((v) => (
                    <div key={v.id} className="p-3 rounded-sm bg-surface-container-low border border-outline-variant">
                      <div className="flex justify-between gap-2">
                        <span className="font-title text-title-md">{v.category?.name}</span>
                        <StatusBadge status={v.verification_status} />
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        {formatDateId(v.incident_date)} • {v.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Konfirmasi Hapus Siswa"
        message={`Apakah Anda yakin ingin menghapus data siswa "${deleteTarget?.full_name}" (NIS: ${deleteTarget?.nis})? Seluruh riwayat terkait akan ikut terhapus.`}
      />
    </div>
  );
}
