import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  CalendarDays,
  ClipboardList,
  Compass,
  FileBarChart,
  HeartHandshake,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  School,
  Settings,
  Sparkles,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiGet } from '../../lib/api';
import { clearAllCache, subscribeCacheInvalidation } from '../../lib/cache';
import { formatDateId, formatFullHeaderDate, getInitials, getRoleLabel, getTimeGreeting } from '../../lib/format';
import type { UserRole, ViolationNotification } from '../../types/database';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, schoolSettings, activeAcademicYear, homeroomClass, signOut } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [recentAlerts, setRecentAlerts] = useState<ViolationNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const role = profile?.role;

  const loadAlertSummary = async () => {
    if (!role || !['guru_bk', 'admin', 'kepala_sekolah', 'wali_kelas'].includes(role)) return;
    try {
      const res = await apiGet<{ rows: ViolationNotification[]; count: number }>(
        '/api/notifications?summary=1'
      );
      setAlertCount(res.count || 0);
      setRecentAlerts(res.rows || []);
    } catch {
      // Non-blocking badge fetch
    }
  };

  useEffect(() => {
    loadAlertSummary();
    const unsub = subscribeCacheInvalidation(() => {
      loadAlertSummary();
    });
    return unsub;
  }, [role]);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  if (!profile) return null;

  const navItems: NavItem[] = [
    {
      to: '/dashboard',
      label: profile.role === 'siswa' ? 'Portal Siswa' : 'Dashboard',
      icon: LayoutDashboard,
      roles: ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'],
    },
    {
      to: '/students',
      label: profile.role === 'wali_kelas' ? 'Siswa Kelas' : 'Data Siswa',
      icon: Users,
      roles: ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah'],
    },
    {
      to: '/classes',
      label: 'Data Kelas',
      icon: School,
      roles: ['admin', 'guru_bk'],
    },
    {
      to: '/consultations',
      label: profile.role === 'siswa' ? 'Konsultasi' : 'Jadwal Konsultasi',
      icon: CalendarDays,
      roles: ['guru_bk', 'siswa', 'kepala_sekolah'],
    },
    {
      to: '/counseling',
      label: 'Catatan Konseling',
      icon: Lock,
      roles: ['guru_bk'],
    },
    {
      to: '/shared-records',
      label: 'Perkembangan',
      icon: Sparkles,
      roles: ['siswa'],
    },
    {
      to: '/coaching',
      label: 'Pembinaan',
      icon: TrendingUp,
      roles: ['guru_bk', 'wali_kelas', 'kepala_sekolah'],
    },
    {
      to: '/violations',
      label: 'Pelanggaran',
      icon: ClipboardList,
      roles: ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'],
    },
    {
      to: '/notifications',
      label: 'Notifikasi BK',
      icon: BellRing,
      roles: ['admin', 'guru_bk', 'kepala_sekolah', 'wali_kelas'],
      badge: alertCount,
    },
    {
      to: '/announcements',
      label: 'Pengumuman',
      icon: Megaphone,
      roles: ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'],
    },
    {
      to: '/reports',
      label: 'Laporan PDF',
      icon: FileBarChart,
      roles: ['admin', 'guru_bk', 'kepala_sekolah'],
    },
    {
      to: '/settings',
      label: 'Pengaturan',
      icon: Settings,
      roles: ['admin'],
    },
    {
      to: '/profile',
      label: 'Profil Saya',
      icon: UserCog,
      roles: ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'],
    },
  ];

  const allowedNav = navItems.filter((item) => item.roles.includes(profile.role));
  const bottomNavItems = allowedNav.slice(0, 4);

  const handleManualRefresh = () => {
    setRefreshing(true);
    clearAllCache();
    showToast('Data disegarkan', 'info', 'Menampilkan data terbaru.');
    window.setTimeout(() => setRefreshing(false), 500);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const schoolName = schoolSettings?.school_name || 'BIMBINGKU';

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-canvas-start via-background to-canvas-end text-on-background">
      {/* Desktop Luminous Blue Gradient Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-gradient-to-b from-sidebar-start to-sidebar-end text-on-sidebar min-h-screen shadow-lg transition-all duration-surface-enter ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div
          className={`px-4 pt-6 pb-4 flex ${
            collapsed ? 'flex-col items-center gap-3' : 'items-center justify-between gap-2'
          }`}
        >
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 overflow-hidden'}`}>
            {schoolSettings?.logo_url ? (
              <img
                src={schoolSettings.logo_url}
                alt={schoolName}
                className="w-10 h-10 rounded-full object-cover bg-surface-elevated border border-on-sidebar/25 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-on-sidebar/15 border border-on-sidebar/25 text-on-sidebar flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <span className="font-title text-title-lg text-on-sidebar tracking-tight block leading-none truncate">
                  BIMBINGKU
                </span>
                <span className="font-body text-body-sm text-on-sidebar-muted block mt-0.5 truncate">
                  {schoolName}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="w-8 h-8 rounded flex items-center justify-center text-on-sidebar-muted hover:bg-on-sidebar/10 hover:text-on-sidebar shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 px-3 py-2 flex flex-col gap-1 overflow-y-auto">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
                  } gap-3 py-2.5 rounded font-label text-label-md transition-colors duration-state-change ${
                    isActive
                      ? 'bg-sidebar-active text-on-primary shadow-md'
                      : 'text-on-sidebar-muted hover:bg-on-sidebar/10 hover:text-on-sidebar'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && item.badge > 0 && (
                  <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-accent-rose text-on-primary font-label text-label-sm tabular-nums">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className={`p-3 m-3 rounded-md bg-on-sidebar/10 border border-on-sidebar/15 flex flex-col gap-2.5 ${collapsed ? 'items-center' : ''}`}>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 text-left'} rounded-sm hover:bg-on-sidebar/10 p-1 -m-1 transition-colors duration-state-change`}
            title="Pengaturan Profil Akun"
          >
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-sidebar-active text-on-primary font-label text-label-md flex items-center justify-center border border-on-sidebar/30">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.full_name} className="w-full h-full object-cover" />
                ) : (
                  getInitials(profile.full_name)
                )}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-success ring-2 ring-sidebar-end" />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-title text-title-md text-on-sidebar truncate">{profile.full_name}</p>
                <p className="font-body text-body-sm text-on-sidebar-muted truncate">
                  {getRoleLabel(profile.role)}
                  {homeroomClass ? ` • ${homeroomClass.name}` : ''}
                </p>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-sm bg-on-sidebar/10 hover:bg-on-sidebar/20 text-on-sidebar font-label text-label-md transition-colors duration-state-change"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <header className="px-4 sm:px-8 pt-5 pb-4 max-w-7xl w-full mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden w-9 h-9 rounded bg-surface-elevated border border-outline-variant flex items-center justify-center text-on-surface shadow-sm shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md sm:text-headline-lg text-primary truncate">
                {getTimeGreeting()}, {profile.full_name}
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant truncate">
                {formatFullHeaderDate()}
                {activeAcademicYear
                  ? ` • Semester ${activeAcademicYear.semester} ${activeAcademicYear.name}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              title="Segarkan Data"
              aria-label="Segarkan data dari server"
              className="w-9 h-9 sm:w-auto sm:px-3 rounded-full sm:rounded bg-surface-elevated border border-outline-variant flex items-center justify-center gap-1.5 text-on-surface hover:bg-secondary shadow-sm font-label text-label-md transition-colors duration-state-change"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-sidebar-active' : ''}`} />
              <span className="hidden md:inline">Segarkan</span>
            </button>

            {['guru_bk', 'admin', 'kepala_sekolah', 'wali_kelas'].includes(profile.role) && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Buka notifikasi pelanggaran"
                  className="relative w-9 h-9 rounded-full bg-surface-elevated border border-outline-variant flex items-center justify-center text-primary hover:bg-secondary shadow-sm transition-colors duration-state-change"
                >
                  <Bell className="w-4 h-4" />
                  {alertCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-accent-rose text-on-primary font-label text-label-sm flex items-center justify-center tabular-nums">
                      {alertCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-surface-elevated border border-outline-variant rounded-md shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between bg-surface">
                      <span className="font-title text-title-md text-on-surface">Notifikasi Ambang Pelanggaran</span>
                      <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm tabular-nums">
                        {alertCount} Aktif
                      </span>
                    </div>
                    <div className="divide-y divide-outline-variant max-h-72 overflow-y-auto">
                      {recentAlerts.length === 0 ? (
                        <p className="p-4 font-body text-body-sm text-on-surface-variant text-center">
                          Tidak ada notifikasi pelanggaran yang perlu ditindaklanjuti.
                        </p>
                      ) : (
                        recentAlerts.map((alert) => (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => navigate('/notifications')}
                            className="w-full text-left p-3.5 hover:bg-surface-container-low transition-colors duration-state-change"
                          >
                            <p className="font-body text-body-sm text-on-surface">
                              <span className="font-label font-semibold">
                                {alert.student?.full_name} ({alert.student?.class_info?.name || '-'})
                              </span>{' '}
                              mencapai {alert.violation_count} kali pelanggaran pada periode {alert.period_key}.
                            </p>
                            <span className="font-body text-body-sm text-on-surface-variant mt-1 block">
                              {formatDateId(alert.created_at, true)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/notifications')}
                      className="w-full py-2.5 text-center border-t border-outline-variant font-label text-label-md text-sidebar-active hover:bg-surface-container-low"
                    >
                      Kelola Semua Notifikasi
                    </button>
                  </div>
                )}
              </div>
            )}

            {profile.role === 'siswa' && (
              <button
                type="button"
                onClick={() => navigate('/consultations')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm transition-colors duration-state-change"
              >
                <HeartHandshake className="w-4 h-4" />
                <span className="hidden sm:inline">Ajukan Konsultasi</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 pb-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-elevated border-t border-outline-variant px-2 py-1.5 grid grid-cols-5 gap-1 shadow-lg"
      >
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1 px-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ${
                  isActive ? 'text-sidebar-active bg-secondary' : 'text-on-surface-variant'
                }`
              }
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center py-1 px-1 rounded-sm font-label text-label-sm text-on-surface-variant"
        >
          <MoreHorizontal className="w-4 h-4 mb-0.5" />
          <span>Lainnya</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-on-surface/45" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full bg-gradient-to-b from-sidebar-start to-sidebar-end text-on-sidebar flex flex-col shadow-2xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-on-sidebar/15">
              <div className="flex items-center gap-2.5">
                <Compass className="w-5 h-5" />
                <span className="font-title text-title-lg">BIMBINGKU</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu"
                className="w-8 h-8 rounded flex items-center justify-center text-on-sidebar-muted hover:bg-on-sidebar/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3.5 py-2.5 rounded font-label text-label-md ${
                        isActive ? 'bg-sidebar-active text-on-primary' : 'text-on-sidebar-muted hover:bg-on-sidebar/10'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-accent-rose text-on-primary text-label-sm tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-on-sidebar/15 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="min-w-0 text-left flex items-center gap-2.5"
              >
                <div className="w-9 h-9 rounded-full overflow-hidden bg-sidebar-active text-on-primary font-label text-label-sm flex items-center justify-center shrink-0">
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.full_name} className="w-full h-full object-cover" />
                  ) : (
                    getInitials(profile.full_name)
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-title text-title-md truncate">{profile.full_name}</p>
                  <p className="font-body text-body-sm text-on-sidebar-muted">{getRoleLabel(profile.role)}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-sm bg-on-sidebar/15 text-on-sidebar font-label text-label-md inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
