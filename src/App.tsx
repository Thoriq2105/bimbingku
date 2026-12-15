import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { ClassesPage } from './pages/ClassesPage';
import { CoachingPage } from './pages/CoachingPage';
import { ConsultationsPage } from './pages/ConsultationsPage';
import { CounselingPage } from './pages/CounselingPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedRecordsPage } from './pages/SharedRecordsPage';
import { StudentsPage } from './pages/StudentsPage';
import { ViolationsPage } from './pages/ViolationsPage';
import type { UserRole } from './types/database';

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-canvas-start via-background to-canvas-end">
        <div className="flex flex-col items-center gap-3 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="font-label text-label-lg">Memuat BIMBINGKU...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/students"
              element={
                <ProtectedRoute allowedRoles={['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah']}>
                  <StudentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/classes"
              element={
                <ProtectedRoute allowedRoles={['admin', 'guru_bk']}>
                  <ClassesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/counseling"
              element={
                <ProtectedRoute allowedRoles={['guru_bk']}>
                  <CounselingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/consultations"
              element={
                <ProtectedRoute allowedRoles={['guru_bk', 'siswa', 'kepala_sekolah']}>
                  <ConsultationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/shared-records"
              element={
                <ProtectedRoute allowedRoles={['siswa']}>
                  <SharedRecordsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coaching"
              element={
                <ProtectedRoute allowedRoles={['guru_bk', 'wali_kelas', 'kepala_sekolah']}>
                  <CoachingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/violations"
              element={
                <ProtectedRoute>
                  <ViolationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute allowedRoles={['admin', 'guru_bk', 'kepala_sekolah', 'wali_kelas']}>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/announcements"
              element={
                <ProtectedRoute>
                  <AnnouncementsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={['admin', 'guru_bk', 'kepala_sekolah']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
