import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { Modal } from '../components/ui/Modal';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { invalidateCache } from '../lib/cache';
import { getInitials, getRoleLabel } from '../lib/format';
import type {
  Profile,
  Student,
  UserRole,
  ViolationCategory,
  ViolationPeriodType,
  ViolationSeverity,
} from '../types/database';
import { compressImageToDataUrl } from '../utils/imageCompress';

export function SettingsPage() {
  const { profile, schoolSettings, refreshSchoolContext } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'school' | 'violations' | 'users'>('school');

  const [schoolForm, setSchoolForm] = useState({
    school_name: '',
    npsn: '',
    address: '',
    phone: '',
    email: '',
    principal_name: '',
    principal_nip: '',
    logo_url: '',
    login_banner_url: '',
    violation_period_type: 'semester' as ViolationPeriodType,
    violation_period_start: '',
    violation_period_end: '',
    violation_threshold: 3,
  });
  const [savingSchool, setSavingSchool] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const [categories, setCategories] = useState<ViolationCategory[]>([]);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({
    name: '',
    severity: 'ringan' as ViolationSeverity,
    description: '',
  });
  const [savingCat, setSavingCat] = useState(false);

  const [users, setUsers] = useState<Profile[]>([]);
  const [unlinkedStudents, setUnlinkedStudents] = useState<Student[]>([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [userForm, setUserForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'guru_bk' as UserRole,
    nip_nis: '',
    phone: '',
    student_id: '',
    is_active: true,
  });
  const [savingUser, setSavingUser] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<Profile | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  useEffect(() => {
    if (schoolSettings) {
      setSchoolForm({
        school_name: schoolSettings.school_name || '',
        npsn: schoolSettings.npsn || '',
        address: schoolSettings.address || '',
        phone: schoolSettings.phone || '',
        email: schoolSettings.email || '',
        principal_name: schoolSettings.principal_name || '',
        principal_nip: schoolSettings.principal_nip || '',
        logo_url: schoolSettings.logo_url || '',
        login_banner_url: schoolSettings.login_banner_url || '',
        violation_period_type: schoolSettings.violation_period_type || 'semester',
        violation_period_start: schoolSettings.violation_period_start
          ? String(schoolSettings.violation_period_start).slice(0, 10)
          : '',
        violation_period_end: schoolSettings.violation_period_end
          ? String(schoolSettings.violation_period_end).slice(0, 10)
          : '',
        violation_threshold: schoolSettings.violation_threshold || 3,
      });
    }
  }, [schoolSettings]);

  const loadSettingsData = useCallback(async () => {
    if (profile?.role !== 'admin') return;
    const [schoolRes, usrRes, stuRes] = await Promise.all([
      apiGet<{ categories: ViolationCategory[] }>('/api/school'),
      apiGet<{ users: Profile[] }>('/api/admin/users'),
      apiGet<{ rows: Student[] }>('/api/students?mode=all_minimal'),
    ]);
    setCategories(schoolRes.categories || []);
    setUsers(usrRes.users || []);
    setUnlinkedStudents(stuRes.rows || []);
  }, [profile?.role]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  if (profile?.role !== 'admin') {
    return (
      <div className="bg-surface-elevated border border-error/30 rounded-md p-8 text-center">
        <h2 className="font-headline text-headline-md text-on-surface">Akses Khusus Administrator</h2>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Halaman pengaturan sekolah dan manajemen akun hanya dapat diakses oleh Admin.
        </p>
      </div>
    );
  }

  const persistSchoolPatch = async (nextForm: typeof schoolForm) => {
    await apiPatch('/api/school', {
      entity: 'school_settings',
      id: schoolSettings?.id || '00000000-0000-0000-0000-000000000001',
      ...nextForm,
      violation_period_start: nextForm.violation_period_start || null,
      violation_period_end: nextForm.violation_period_end || null,
      violation_threshold: Number(nextForm.violation_threshold) || 3,
    });
    await refreshSchoolContext();
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, { maxDim: 240, mimeType: 'image/png' });
      const next = { ...schoolForm, logo_url: dataUrl };
      setSchoolForm(next);
      await persistSchoolPatch(next);
      showToast('Logo sekolah berhasil disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan logo sekolah', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxDim: 960,
        mimeType: 'image/jpeg',
        quality: 0.78,
      });
      const next = { ...schoolForm, login_banner_url: dataUrl };
      setSchoolForm(next);
      await persistSchoolPatch(next);
      showToast('Banner foto login berhasil disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan banner login', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleRemoveBanner = async () => {
    setUploadingBanner(true);
    try {
      const next = { ...schoolForm, login_banner_url: '' };
      setSchoolForm(next);
      await persistSchoolPatch(next);
      showToast('Banner login dihapus', 'info');
    } catch (err) {
      showToast('Gagal menghapus banner', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    try {
      await persistSchoolPatch(schoolForm);
      showToast('Pengaturan sekolah disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan pengaturan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingSchool(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSavingCat(true);
    try {
      await apiPost('/api/school', { ...catForm, entity: 'violation_category' });
      showToast('Kategori pelanggaran ditambahkan', 'success');
      setCatModalOpen(false);
      setCatForm({ name: '', severity: 'ringan', description: '' });
      loadSettingsData();
    } catch (err) {
      showToast('Gagal menambah kategori', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategory = async (cat: ViolationCategory) => {
    await apiPatch('/api/school', {
      entity: 'violation_category',
      id: cat.id,
      is_active: !cat.is_active,
    });
    loadSettingsData();
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({
      full_name: '',
      email: '',
      password: '',
      role: 'guru_bk',
      nip_nis: '',
      phone: '',
      student_id: '',
      is_active: true,
    });
    setUserModalOpen(true);
  };

  const openEditUser = (u: Profile) => {
    const linked = unlinkedStudents.find((s) => s.user_id === u.id);
    setEditingUser(u);
    setUserForm({
      full_name: u.full_name,
      email: u.email,
      password: '',
      role: u.role,
      nip_nis: u.nip_nis || '',
      phone: u.phone || '',
      student_id: linked?.id || '',
      is_active: u.is_active,
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      if (editingUser) {
        await apiPatch('/api/admin/users', {
          id: editingUser.id,
          full_name: userForm.full_name,
          role: userForm.role,
          nip_nis: userForm.nip_nis,
          phone: userForm.phone,
          is_active: userForm.is_active,
          new_password: userForm.password || undefined,
          student_id: userForm.role === 'siswa' ? userForm.student_id : undefined,
        });
      } else {
        await apiPost('/api/admin/users', {
          email: userForm.email,
          password: userForm.password,
          full_name: userForm.full_name,
          role: userForm.role,
          nip_nis: userForm.nip_nis,
          phone: userForm.phone,
          student_id: userForm.role === 'siswa' ? userForm.student_id : undefined,
        });
      }

      invalidateCache(['students:', 'classes:']);
      showToast(editingUser ? 'Akun pengguna diperbarui' : 'Akun pengguna berhasil dibuat', 'success');
      setUserModalOpen(false);
      loadSettingsData();
    } catch (err) {
      showToast('Operasi akun gagal', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return;
    setDeletingUser(true);
    try {
      await apiDelete(`/api/admin/users?id=${deleteUserTarget.id}`);
      showToast('Akun pengguna dihapus', 'success');
      setDeleteUserTarget(null);
      loadSettingsData();
    } catch (err) {
      showToast('Gagal menghapus akun', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeletingUser(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm">
        <h2 className="font-headline text-headline-md text-primary">Pengaturan Sekolah & Hak Akses</h2>
        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
          Kelola identitas sekolah, banner login, aturan kedisiplinan, dan akun pengguna.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant">
        {[
          { id: 'school', label: 'Identitas & Logo Sekolah', icon: Building2 },
          { id: 'violations', label: 'Periode & Kategori Pelanggaran', icon: ShieldAlert },
          { id: 'users', label: 'Manajemen Akun & Peran', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'school' | 'violations' | 'users')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 font-label text-label-md border-b-2 transition-colors ${
                tab === item.id
                  ? 'border-sidebar-active text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'school' && (
        <form
          onSubmit={handleSaveSchool}
          className="bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-outline-variant">
            <div className="flex items-center gap-4">
              {schoolForm.logo_url ? (
                <img
                  src={schoolForm.logo_url}
                  alt="Logo Sekolah"
                  className="w-16 h-16 rounded-md object-cover border border-outline bg-surface shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-md bg-secondary text-primary flex items-center justify-center font-title shrink-0">
                  LOGO
                </div>
              )}
              <div>
                <p className="font-title text-title-md text-on-surface">Logo Sekolah</p>
                <p className="font-body text-body-sm text-on-surface-variant">Tampil di sidebar, login, dan kop PDF.</p>
                <label className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-sm bg-secondary text-primary font-label text-label-md hover:bg-secondary-hover cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{uploadingLogo ? 'Memproses...' : 'Unggah Logo'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {schoolForm.login_banner_url ? (
                <img
                  src={schoolForm.login_banner_url}
                  alt="Banner Login"
                  className="w-28 h-16 rounded-md object-cover border border-outline bg-surface shrink-0"
                />
              ) : (
                <div className="w-28 h-16 rounded-md bg-secondary text-primary flex items-center justify-center shrink-0">
                  <ImageIcon className="w-6 h-6" />
                </div>
              )}
              <div>
                <p className="font-title text-title-md text-on-surface">Banner Foto Halaman Login</p>
                <p className="font-body text-body-sm text-on-surface-variant">Foto sekolah pada halaman masuk.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-sm bg-secondary text-primary font-label text-label-md hover:bg-secondary-hover cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingBanner ? 'Memproses...' : 'Unggah Banner'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadBanner} className="hidden" />
                  </label>
                  {schoolForm.login_banner_url && (
                    <button
                      type="button"
                      disabled={uploadingBanner}
                      onClick={handleRemoveBanner}
                      className="px-2.5 py-1.5 rounded-sm bg-error-container text-on-error-container font-label text-label-sm hover:bg-red-200 disabled:opacity-60"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block font-label text-label-md mb-1">Nama Sekolah *</label>
            <input
              required
              value={schoolForm.school_name}
              onChange={(e) => setSchoolForm({ ...schoolForm, school_name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">NPSN</label>
            <input
              value={schoolForm.npsn}
              onChange={(e) => setSchoolForm({ ...schoolForm, npsn: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md font-mono"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Telepon Sekolah</label>
            <input
              value={schoolForm.phone}
              onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Email Resmi Sekolah</label>
            <input
              type="email"
              value={schoolForm.email}
              onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Nama Kepala Sekolah</label>
            <input
              value={schoolForm.principal_name}
              onChange={(e) => setSchoolForm({ ...schoolForm, principal_name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">NIP Kepala Sekolah</label>
            <input
              value={schoolForm.principal_nip}
              onChange={(e) => setSchoolForm({ ...schoolForm, principal_nip: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-label text-label-md mb-1">Alamat Sekolah</label>
            <textarea
              rows={2}
              value={schoolForm.address}
              onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end pt-2 border-t border-outline-variant">
            <button
              type="submit"
              disabled={savingSchool}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {savingSchool && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Identitas Sekolah</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'violations' && (
        <div className="flex flex-col gap-gutter-md">
          <form
            onSubmit={handleSaveSchool}
            className="bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            <div className="sm:col-span-3">
              <h3 className="font-title text-title-lg text-primary">Aturan Penghitungan Pelanggaran Otomatis</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Notifikasi otomatis dibuat untuk Guru BK & Admin jika siswa mencapai ambang batas dalam periode terpilih.
              </p>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Periode Penghitungan</label>
              <select
                value={schoolForm.violation_period_type}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, violation_period_type: e.target.value as ViolationPeriodType })
                }
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="semester">Per Semester (Tahun Ajaran Aktif)</option>
                <option value="academic_year">Per Tahun Ajaran</option>
                <option value="custom">Rentang Tanggal Khusus</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Ambang Batas Notifikasi (Kali)</label>
              <input
                type="number"
                min={1}
                value={schoolForm.violation_threshold}
                onChange={(e) => setSchoolForm({ ...schoolForm, violation_threshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md tabular-nums"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingSchool}
                className="w-full px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary"
              >
                Simpan Aturan Periode
              </button>
            </div>
            {schoolForm.violation_period_type === 'custom' && (
              <>
                <div>
                  <label className="block font-label text-label-md mb-1">Tanggal Mulai Periode</label>
                  <input
                    type="date"
                    required
                    value={schoolForm.violation_period_start}
                    onChange={(e) => setSchoolForm({ ...schoolForm, violation_period_start: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Tanggal Akhir Periode</label>
                  <input
                    type="date"
                    required
                    value={schoolForm.violation_period_end}
                    onChange={(e) => setSchoolForm({ ...schoolForm, violation_period_end: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
                  />
                </div>
              </>
            )}
          </form>

          <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-title text-title-lg text-primary">Kategori Pelanggaran Siswa</h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kategori</span>
              </button>
            </div>
            <div className="divide-y divide-outline-variant">
              {categories.map((cat) => (
                <div key={cat.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-title text-title-md text-on-surface">{cat.name}</span>
                      <StatusBadge status={cat.severity} />
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">{cat.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleCategory(cat)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm ${
                      cat.is_active
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {cat.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
          <div className="p-5 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-title text-title-lg text-primary">Daftar Akun Pengguna ({users.length})</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Kelola akun, peran akses, status aktif, dan atur ulang kata sandi pengguna.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary"
            >
              <UserPlus className="w-4 h-4" />
              <span>Buat Akun Baru</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse responsive-table">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-md text-on-surface-variant">
                  <th className="py-3 px-4">Nama & Email</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">NIP / NIS</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-container-low/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full overflow-hidden bg-secondary text-primary font-label text-label-sm flex items-center justify-center shrink-0 border border-outline-variant">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt={u.full_name} className="w-full h-full object-cover" />
                          ) : (
                            getInitials(u.full_name)
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-title text-title-md text-on-surface truncate">{u.full_name}</p>
                          <p className="font-body text-body-sm text-on-surface-variant truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-label text-label-md text-primary">{getRoleLabel(u.role)}</td>
                    <td className="py-3 px-4 font-mono text-mono-sm text-on-surface-variant">{u.nip_nis || '-'}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={u.is_active ? 'aktif' : 'nonaktif'} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          title="Edit / Reset Kata Sandi"
                          className="p-2 rounded-sm bg-secondary text-on-secondary hover:bg-secondary-hover"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {u.id !== profile.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteUserTarget(u)}
                            title="Hapus Akun"
                            className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Tambah Kategori Pelanggaran">
        <form onSubmit={handleAddCategory} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Nama Kategori *</label>
            <input
              required
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Tingkat Pelanggaran</label>
            <select
              value={catForm.severity}
              onChange={(e) => setCatForm({ ...catForm, severity: e.target.value as ViolationSeverity })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="ringan">Ringan</option>
              <option value="sedang">Sedang</option>
              <option value="berat">Berat</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCat}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md"
            >
              {savingCat && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Kategori</span>
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Kelola Akun: ${editingUser.full_name}` : 'Buat Akun Pengguna Baru'}
      >
        <form onSubmit={handleSaveUser} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Nama Lengkap *</label>
            <input
              required
              value={userForm.full_name}
              onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          {!editingUser && (
            <div>
              <label className="block font-label text-label-md mb-1">Email Login *</label>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          )}
          <div>
            <label className="block font-label text-label-md mb-1">
              {editingUser ? 'Reset Kata Sandi (Opsional, min. 6 karakter)' : 'Kata Sandi Awal * (min. 6 karakter)'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                placeholder={editingUser ? 'Kosongkan jika tidak diubah' : 'Minimal 6 karakter'}
                className="w-full pl-9 pr-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Peran Pengguna *</label>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="admin">Administrator</option>
                <option value="guru_bk">Guru BK</option>
                <option value="wali_kelas">Wali Kelas</option>
                <option value="kepala_sekolah">Kepala Sekolah</option>
                <option value="siswa">Siswa</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">NIP / NIS</label>
              <input
                value={userForm.nip_nis}
                onChange={(e) => setUserForm({ ...userForm, nip_nis: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md font-mono"
              />
            </div>
          </div>
          {userForm.role === 'siswa' && (
            <div>
              <label className="block font-label text-label-md mb-1">Tautkan ke Data Siswa</label>
              <select
                value={userForm.student_id}
                onChange={(e) => setUserForm({ ...userForm, student_id: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              >
                <option value="">-- Pilih Data Siswa --</option>
                {unlinkedStudents
                  .filter((s) => !s.user_id || s.user_id === editingUser?.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.nis})
                    </option>
                  ))}
              </select>
            </div>
          )}
          {editingUser && (
            <label className="flex items-center gap-2 font-body text-body-md">
              <input
                type="checkbox"
                checked={userForm.is_active}
                onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })}
                className="rounded border-outline text-sidebar-active"
              />
              <span>Akun aktif (dapat login)</span>
            </label>
          )}
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {savingUser && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingUser ? 'Simpan Perubahan' : 'Buat Akun'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        onConfirm={handleDeleteUser}
        loading={deletingUser}
        title="Hapus Akun Pengguna"
        message={`Hapus akun "${deleteUserTarget?.full_name}" (${deleteUserTarget?.email}) secara permanen?`}
      />
    </div>
  );
}
