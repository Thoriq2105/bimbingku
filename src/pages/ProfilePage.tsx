import React, { useEffect, useState } from 'react';
import { Camera, KeyRound, Loader2, Save, Trash2, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiPatch } from '../lib/api';
import { getInitials, getRoleLabel } from '../lib/format';
import { compressImageToDataUrl } from '../utils/imageCompress';

export function ProfilePage() {
  const { profile, homeroomClass, studentRecord, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
      setAvatarUrl(profile.avatar_url || '');
    }
  }, [profile]);

  if (!profile) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDim: 256,
        mimeType: 'image/jpeg',
        quality: 0.85,
      });
      setAvatarUrl(compressed);
      showToast('Foto profil dipilih', 'info', 'Klik Simpan Perubahan Profil untuk menyimpan.');
    } catch {
      showToast('Gagal memproses gambar', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast('Validasi gagal', 'warning', 'Nama lengkap tidak boleh kosong.');
      return;
    }

    setSavingProfile(true);
    try {
      await apiPatch('/api/auth/profile', {
        full_name: fullName.trim(),
        phone: phone.trim(),
        avatar_url: avatarUrl,
      });
      await refreshProfile();
      showToast('Profil berhasil diperbarui', 'success');
    } catch (err) {
      showToast('Gagal memperbarui profil', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      showToast('Validasi gagal', 'warning', 'Masukkan kata sandi saat ini dan kata sandi baru.');
      return;
    }
    if (newPassword.length < 6) {
      showToast('Validasi gagal', 'warning', 'Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Validasi gagal', 'warning', 'Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      await apiPatch('/api/auth/profile', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Kata sandi berhasil diubah', 'success');
    } catch (err) {
      showToast('Gagal mengubah kata sandi', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center gap-4">
        <div className="w-14 h-14 rounded-full overflow-hidden bg-sidebar-active text-on-primary font-title text-title-lg flex items-center justify-center shrink-0 border border-outline-variant">
          {avatarUrl ? (
            <img src={avatarUrl} alt={profile.full_name} className="w-full h-full object-cover" />
          ) : (
            getInitials(profile.full_name)
          )}
        </div>
        <div>
          <h2 className="font-headline text-headline-md text-primary">Pengaturan Profil Akun</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {getRoleLabel(profile.role)}
            {homeroomClass ? ` • Wali Kelas ${homeroomClass.name}` : ''}
            {studentRecord ? ` • Kelas ${studentRecord.class_info?.name || '-'}` : ''}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
        {/* Profile Details & Photo */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-outline-variant">
            <User className="w-5 h-5 text-sidebar-active" />
            <h3 className="font-title text-title-lg text-on-surface">Identitas & Foto Profil</h3>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-secondary text-primary font-headline text-headline-md flex items-center justify-center border border-outline">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Foto Profil" className="w-full h-full object-cover" />
              ) : (
                getInitials(fullName || profile.full_name)
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-sm bg-secondary text-primary font-label text-label-md hover:bg-secondary-hover cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>Ubah Foto Profil</span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-error-container text-on-error-container font-label text-label-md hover:bg-red-200"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-label-md mb-1">Email Akun</label>
              <input
                disabled
                value={profile.email}
                className="w-full px-3 py-2 rounded-sm border border-outline-variant bg-surface-container-low text-body-md text-on-surface-variant"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">NIP / NIS</label>
              <input
                disabled
                value={profile.nip_nis || studentRecord?.nis || '-'}
                className="w-full px-3 py-2 rounded-sm border border-outline-variant bg-surface-container-low text-body-md font-mono text-on-surface-variant"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Nama Lengkap *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Nomor Telepon / HP</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-outline-variant">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Simpan Perubahan Profil</span>
            </button>
          </div>
        </form>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-outline-variant">
            <KeyRound className="w-5 h-5 text-sidebar-active" />
            <h3 className="font-title text-title-lg text-on-surface">Keamanan & Kata Sandi</h3>
          </div>

          <div>
            <label className="block font-label text-label-md mb-1">Kata Sandi Saat Ini *</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>

          <div>
            <label className="block font-label text-label-md mb-1">Kata Sandi Baru * (min. 6 karakter)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>

          <div>
            <label className="block font-label text-label-md mb-1">Konfirmasi Kata Sandi Baru *</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>

          <div className="flex justify-end pt-3 mt-auto border-t border-outline-variant">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover disabled:opacity-60"
            >
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Perbarui Kata Sandi</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
