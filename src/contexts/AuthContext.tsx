import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { clearAllCache } from '../lib/cache';
import type { AcademicYear, Profile, SchoolClass, SchoolSettings, Student } from '../types/database';

interface MeResponse {
  configured: boolean;
  needsBootstrap: boolean;
  profile: Profile | null;
  studentRecord: Student | null;
  homeroomClass: SchoolClass | null;
  schoolSettings: SchoolSettings | null;
  activeAcademicYear: AcademicYear | null;
}

interface AuthContextValue {
  configured: boolean;
  needsBootstrap: boolean;
  profile: Profile | null;
  studentRecord: Student | null;
  homeroomClass: SchoolClass | null;
  schoolSettings: SchoolSettings | null;
  activeAcademicYear: AcademicYear | null;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  bootstrapAdmin: (fullName: string, email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshSchoolContext: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [configured, setConfigured] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [studentRecord, setStudentRecord] = useState<Student | null>(null);
  const [homeroomClass, setHomeroomClass] = useState<SchoolClass | null>(null);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);
  const [activeAcademicYear, setActiveAcademicYear] = useState<AcademicYear | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const data = await apiGet<MeResponse>('/api/auth/me');
      setConfigured(data.configured);
      setNeedsBootstrap(data.needsBootstrap);
      setProfile(data.profile);
      setStudentRecord(data.studentRecord);
      setHomeroomClass(data.homeroomClass);
      setSchoolSettings(data.schoolSettings);
      setActiveAcademicYear(data.activeAcademicYear);
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const signIn = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await apiPost('/api/auth/login', { email, password });
      await loadSession();
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Gagal masuk.' };
    }
  };

  const bootstrapAdmin = async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      await apiPost('/api/auth/bootstrap', { full_name: fullName, email, password });
      await loadSession();
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Gagal membuat akun admin.' };
    }
  };

  const signOut = async () => {
    clearAllCache();
    try {
      await apiPost('/api/auth/logout');
    } finally {
      setProfile(null);
      setStudentRecord(null);
      setHomeroomClass(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        configured,
        needsBootstrap,
        profile,
        studentRecord,
        homeroomClass,
        schoolSettings,
        activeAcademicYear,
        loading,
        authError,
        signIn,
        bootstrapAdmin,
        signOut,
        refreshSchoolContext: loadSession,
        refreshProfile: loadSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
