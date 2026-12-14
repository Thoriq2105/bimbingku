import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Edit3, Loader2, Plus, School, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { invalidateCache, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { AcademicYear, Profile, SchoolClass } from '../types/database';

export function ClassesPage() {
  const { profile, refreshSchoolContext } = useAuth();
  const { showToast } = useToast();
  const isAdmin = profile?.role === 'admin';

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [homeroomTeachers, setHomeroomTeachers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState({
    name: '',
    grade_level: 'X',
    academic_year_id: '',
    homeroom_teacher_id: '',
  });
  const [savingClass, setSavingClass] = useState(false);

  const [ayModalOpen, setAyModalOpen] = useState(false);
  const [ayForm, setAyForm] = useState({
    name: '2026/2027',
    semester: 'Ganjil' as 'Ganjil' | 'Genap',
    start_date: '2026-07-13',
    end_date: '2026-12-20',
    is_active: true,
  });
  const [savingAy, setSavingAy] = useState(false);

  const [deleteClass, setDeleteClass] = useState<SchoolClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [schoolRes, clsRes] = await Promise.all([
        apiGet<{ academicYears: AcademicYear[] }>('/api/school'),
        apiGet<{ classes: SchoolClass[]; homeroomTeachers: Profile[] }>('/api/classes'),
      ]);

      setAcademicYears(schoolRes.academicYears || []);
      setClasses(clsRes.classes || []);
      setHomeroomTeachers(clsRes.homeroomTeachers || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadData]);

  const openCreateClass = () => {
    const activeAy = academicYears.find((a) => a.is_active) || academicYears[0];
    setEditingClassId(null);
    setClassForm({
      name: '',
      grade_level: 'X',
      academic_year_id: activeAy?.id || '',
      homeroom_teacher_id: '',
    });
    setClassModalOpen(true);
  };

  const openEditClass = (cls: SchoolClass) => {
    setEditingClassId(cls.id);
    setClassForm({
      name: cls.name,
      grade_level: cls.grade_level,
      academic_year_id: cls.academic_year_id,
      homeroom_teacher_id: cls.homeroom_teacher_id || '',
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.name.trim() || !classForm.academic_year_id) {
      showToast('Validasi gagal', 'warning', 'Nama kelas dan tahun ajaran wajib diisi.');
      return;
    }

    setSavingClass(true);
    try {
      const payload = {
        name: classForm.name.trim(),
        grade_level: classForm.grade_level.trim(),
        academic_year_id: classForm.academic_year_id,
        homeroom_teacher_id: classForm.homeroom_teacher_id || null,
      };

      if (editingClassId) {
        await apiPatch('/api/classes', { ...payload, id: editingClassId });
      } else {
        await apiPost('/api/classes', payload);
      }

      invalidateCache(['classes:', 'students:', 'dashboard:']);
      showToast(editingClassId ? 'Kelas diperbarui' : 'Kelas baru ditambahkan', 'success');
      setClassModalOpen(false);
    } catch (err) {
      showToast('Gagal menyimpan kelas', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!deleteClass) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/classes?id=${deleteClass.id}`);
      invalidateCache(['classes:', 'students:', 'dashboard:']);
      showToast('Kelas dihapus', 'success', deleteClass.name);
      setDeleteClass(null);
    } catch {
      showToast('Gagal menghapus kelas', 'error', 'Pastikan tidak ada siswa yang masih terdaftar di kelas ini.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveAy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAy(true);
    try {
      await apiPost('/api/school', { ...ayForm, entity: 'academic_year' });
      await refreshSchoolContext();
      invalidateCache(['classes:', 'dashboard:']);
      showToast('Tahun ajaran ditambahkan', 'success');
      setAyModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Gagal menambah tahun ajaran', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingAy(false);
    }
  };

  const handleActivateAy = async (id: string) => {
    try {
      await apiPatch('/api/school', { entity: 'academic_year', id });
      await refreshSchoolContext();
      invalidateCache(['dashboard:']);
      showToast('Tahun ajaran aktif diperbarui', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal mengaktifkan semester', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Classes Section */}
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">Pengelolaan Kelas & Tahun Ajaran</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Atur rombongan belajar, penetapan wali kelas binaan, dan periode tahun ajaran sekolah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAyModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md hover:bg-secondary-hover"
            >
              <Calendar className="w-4 h-4" />
              <span>Tambah Tahun Ajaran</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateClass}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kelas</span>
          </button>
        </div>
      </section>

      {/* Academic Years Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {academicYears.map((ay) => (
          <article
            key={ay.id}
            className={`rounded-md p-4 border shadow-sm flex items-center justify-between gap-3 ${
              ay.is_active
                ? 'bg-surface-elevated border-sidebar-active'
                : 'bg-surface-elevated/80 border-outline-variant'
            }`}
          >
            <div>
              <p className="font-title text-title-md text-on-surface">
                {ay.name} • Semester {ay.semester}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {formatDateId(ay.start_date)} – {formatDateId(ay.end_date)}
              </p>
            </div>
            {ay.is_active ? (
              <StatusBadge status="aktif" />
            ) : (
              isAdmin && (
                <button
                  type="button"
                  onClick={() => handleActivateAy(ay.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-secondary text-primary font-label text-label-sm hover:bg-secondary-hover"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Aktifkan</span>
                </button>
              )
            )}
          </article>
        ))}
      </section>

      {/* Classes Table */}
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat daftar kelas...</div>
        ) : classes.length === 0 ? (
          <EmptyState
            icon={<School className="w-6 h-6" />}
            title="Belum ada kelas terdaftar"
            description="Buat kelas terlebih dahulu agar siswa dapat ditempatkan ke dalam kelas."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">Nama Kelas</th>
                  <th className="py-3 px-4">Tingkat</th>
                  <th className="py-3 px-4">Tahun Ajaran</th>
                  <th className="py-3 px-4">Wali Kelas Binaan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {classes.map((cls) => (
                  <tr key={cls.id} className="hover:bg-surface-container-low/70">
                    <td className="py-3 px-4 font-title text-title-md text-on-surface">{cls.name}</td>
                    <td className="py-3 px-4 font-body text-body-md text-on-surface">{cls.grade_level}</td>
                    <td className="py-3 px-4 font-body text-body-md text-on-surface-variant">
                      {cls.academic_year ? `${cls.academic_year.name} (${cls.academic_year.semester})` : '-'}
                    </td>
                    <td className="py-3 px-4 font-body text-body-md text-on-surface">
                      {cls.homeroom_teacher?.full_name || (
                        <span className="text-on-surface-variant italic">Belum ditetapkan</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditClass(cls)}
                          className="p-2 rounded-sm bg-secondary text-on-secondary hover:bg-secondary-hover"
                          title="Edit Kelas"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteClass(cls)}
                          className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                          title="Hapus Kelas"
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
      </section>

      {/* Class Modal */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClassId ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
      >
        <form onSubmit={handleSaveClass} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Nama Kelas *</label>
            <input
              required
              placeholder="Contoh: XI IPA 2"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tingkat *</label>
            <input
              required
              placeholder="Contoh: X / XI / XII atau 7 / 8 / 9"
              value={classForm.grade_level}
              onChange={(e) => setClassForm({ ...classForm, grade_level: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tahun Ajaran *</label>
            <select
              required
              value={classForm.academic_year_id}
              onChange={(e) => setClassForm({ ...classForm, academic_year_id: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="">-- Pilih Tahun Ajaran --</option>
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.name} — {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Wali Kelas</label>
            <select
              value={classForm.homeroom_teacher_id}
              onChange={(e) => setClassForm({ ...classForm, homeroom_teacher_id: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="">-- Belum ditetapkan --</option>
              {homeroomTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setClassModalOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingClass}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {savingClass && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Kelas</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Academic Year Modal */}
      <Modal open={ayModalOpen} onClose={() => setAyModalOpen(false)} title="Tambah Tahun Ajaran & Semester">
        <form onSubmit={handleSaveAy} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Tahun Ajaran *</label>
              <input
                required
                placeholder="2026/2027"
                value={ayForm.name}
                onChange={(e) => setAyForm({ ...ayForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Semester *</label>
              <select
                value={ayForm.semester}
                onChange={(e) => setAyForm({ ...ayForm, semester: e.target.value as 'Ganjil' | 'Genap' })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Tanggal Mulai *</label>
              <input
                type="date"
                required
                value={ayForm.start_date}
                onChange={(e) => setAyForm({ ...ayForm, start_date: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Tanggal Selesai *</label>
              <input
                type="date"
                required
                value={ayForm.end_date}
                onChange={(e) => setAyForm({ ...ayForm, end_date: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-body text-body-md">
            <input
              type="checkbox"
              checked={ayForm.is_active}
              onChange={(e) => setAyForm({ ...ayForm, is_active: e.target.checked })}
              className="rounded border-outline text-sidebar-active"
            />
            <span>Langsung jadikan periode aktif</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setAyModalOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingAy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {savingAy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Tahun Ajaran</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteClass)}
        onClose={() => setDeleteClass(null)}
        onConfirm={handleDeleteClass}
        loading={deleting}
        title="Hapus Kelas"
        message={`Hapus kelas "${deleteClass?.name}"? Kelas yang masih memiliki siswa tidak dapat dihapus.`}
      />
    </div>
  );
}
