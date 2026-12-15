import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, Compass, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { configured, needsBootstrap, profile, schoolSettings, signIn, bootstrapAdmin, authError, loading } =
    useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!loading && profile) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError('Email dan kata sandi wajib diisi.');
      return;
    }

    if (needsBootstrap && (!fullName.trim() || password.length < 6)) {
      setFormError('Nama lengkap dan kata sandi minimal 6 karakter wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = needsBootstrap
        ? await bootstrapAdmin(fullName, email, password)
        : await signIn(email, password);
      if (error) setFormError(error);
    } finally {
      setSubmitting(false);
    }
  };

  const schoolName = schoolSettings?.school_name || 'Sistem Manajemen BK Sekolah';
  const bannerUrl = schoolSettings?.login_banner_url;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-canvas-start via-background to-canvas-end">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-lg overflow-hidden shadow-xl border border-outline-variant bg-surface-elevated">
        {/* Left Branding Panel — Preserves Reference Luminous Blue Colors + Editable Banner Photo */}
        <div className="lg:col-span-5 relative bg-gradient-to-b from-sidebar-start to-sidebar-end text-on-sidebar p-7 sm:p-9 flex flex-col justify-between gap-6 overflow-hidden">
          {bannerUrl && (
            <>
              <img
                src={bannerUrl}
                alt={`Banner ${schoolName}`}
                className="absolute inset-0 w-full h-full object-cover opacity-30"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-sidebar-start/85 via-sidebar-start/75 to-sidebar-end/90" />
            </>
          )}

          <div className="relative z-10">
            <div className="flex items-center gap-3">
              {schoolSettings?.logo_url ? (
                <img
                  src={schoolSettings.logo_url}
                  alt={schoolName}
                  className="w-11 h-11 rounded-full object-cover bg-surface-elevated border border-on-sidebar/30 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-on-sidebar/15 border border-on-sidebar/25 flex items-center justify-center shrink-0">
                  <Compass className="w-6 h-6 text-on-sidebar" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-headline text-headline-md text-on-sidebar tracking-tight">BIMBINGKU</h1>
                <p className="font-body text-body-sm text-on-sidebar-muted truncate">{schoolName}</p>
              </div>
            </div>

            {bannerUrl && (
              <div className="mt-6 rounded-md overflow-hidden border border-on-sidebar/20 shadow-md">
                <img
                  src={bannerUrl}
                  alt={`Foto ${schoolName}`}
                  className="w-full h-36 object-cover"
                />
              </div>
            )}

            <div className={bannerUrl ? 'mt-5' : 'mt-8'}>
              <h2 className="font-headline text-headline-lg text-on-sidebar leading-snug">
                Pendampingan Siswa yang Aman, Terstruktur, dan Terpercaya
              </h2>
              <p className="font-body text-body-md text-on-sidebar-muted mt-3 leading-relaxed">
                Layanan Bimbingan dan Konseling terpadu bagi Guru BK, Wali Kelas, Kepala Sekolah, Administrator, dan Siswa.
              </p>
            </div>
          </div>

          <div className="relative z-10 p-4 rounded-md bg-on-sidebar/10 border border-on-sidebar/15 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-on-sidebar shrink-0 mt-0.5" />
            <p className="font-body text-body-sm text-on-sidebar-muted">
              Privasi catatan konseling siswa terjaga aman dan hanya dapat diakses oleh Guru BK berwenang.
            </p>
          </div>
        </div>

        {/* Right Login / Initial Admin Setup Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="font-headline text-headline-lg text-primary">
              {needsBootstrap ? 'Aktivasi Akun Administrator Pertama' : 'Masuk ke Akun Anda'}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              {needsBootstrap
                ? 'Silakan buat akun Administrator utama sekolah untuk memulai pengelolaan sistem.'
                : 'Gunakan email dan kata sandi yang terdaftar di sekolah.'}
            </p>
          </div>

          {!configured && (
            <div className="mb-5 p-4 rounded-sm bg-warning-container border border-warning/30 text-on-warning-container flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="font-body text-body-sm">
                <p className="font-semibold">Konfigurasi sistem belum lengkap.</p>
                <p className="mt-0.5">Hubungi Administrator sistem untuk memeriksa koneksi server sekolah.</p>
              </div>
            </div>
          )}

          {(formError || authError) && (
            <div className="mb-5 p-3.5 rounded-sm bg-error-container border border-error/25 text-on-error-container flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="font-body text-body-md">{formError || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {needsBootstrap && (
              <div>
                <label htmlFor="setup-name" className="block font-label text-label-md text-on-surface mb-1.5">
                  Nama Lengkap Admin
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Administrator Sekolah"
                    className="w-full pl-10 pr-4 py-2.5 rounded-sm border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:border-sidebar-active focus:ring-1 focus:ring-sidebar-active"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block font-label text-label-md text-on-surface mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sekolah.sch.id"
                  className="w-full pl-10 pr-4 py-2.5 rounded-sm border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:border-sidebar-active focus:ring-1 focus:ring-sidebar-active"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block font-label text-label-md text-on-surface mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsBootstrap ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                  className="w-full pl-10 pr-11 py-2.5 rounded-sm border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:border-sidebar-active focus:ring-1 focus:ring-sidebar-active"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !configured}
              className="mt-2 w-full py-2.5 px-4 rounded-sm bg-sidebar-active hover:bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 transition-colors duration-state-change"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {submitting
                  ? 'Memproses...'
                  : needsBootstrap
                    ? 'Buat Akun Admin & Masuk'
                    : 'Masuk ke BIMBINGKU'}
              </span>
            </button>
          </form>

          {!needsBootstrap && (
            <p className="mt-6 font-body text-body-sm text-on-surface-variant text-center">
              Belum memiliki akun atau lupa kata sandi? Hubungi Administrator atau Guru BK sekolah Anda.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
