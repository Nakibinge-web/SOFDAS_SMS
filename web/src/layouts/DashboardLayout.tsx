import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  BookOpen,
  Briefcase,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  UserCircle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { admissionsApi } from '../api/endpoints';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  permissions?: string[];
  badgeCount?: number;
  section: 'overview' | 'academics' | 'account';
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/students': 'Students',
  '/staff': 'Staff & Teachers',
  '/employees': 'Employees Directory',
  '/attendance': 'Attendance',
  '/subjects': 'Subjects',
  '/classes': 'Classes',
  '/academic-years': 'Academic Years & Structure',
  '/academic-calendar': 'Academic Calendar',
  '/examinations': 'Examinations & Results',
  '/grading': 'Grading System',
  '/timetables': 'Timetable Management',
  '/admissions': 'Admissions',
  '/profile': 'Profile Settings',
};

export function DashboardLayout() {
  const { user, logout, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingAdmissions, setPendingAdmissions] = useState(0);

  const canViewAdmissions = hasAnyPermission(['admissions.view']);

  const refreshPendingAdmissions = useCallback(async () => {
    if (!canViewAdmissions) {
      setPendingAdmissions(0);
      return;
    }
    try {
      const res = await admissionsApi.pendingCount();
      setPendingAdmissions(res.data.data.pending_count ?? 0);
    } catch {
      // Ignore transient network failures during background polling
    }
  }, [canViewAdmissions]);

  useEffect(() => {
    if (!canViewAdmissions) return;
    refreshPendingAdmissions();

    const interval = window.setInterval(refreshPendingAdmissions, 15000);
    const onFocus = () => refreshPendingAdmissions();
    const onUpdated = () => refreshPendingAdmissions();

    window.addEventListener('focus', onFocus);
    window.addEventListener('sms:admissions-updated', onUpdated);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('sms:admissions-updated', onUpdated);
    };
  }, [canViewAdmissions, refreshPendingAdmissions]);

  const navItems: NavItem[] = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
      section: 'overview',
    },
    {
      to: '/students',
      label: 'Students',
      icon: <Users className="h-[18px] w-[18px]" />,
      permissions: ['students.view'],
      section: 'academics',
    },
    {
      to: '/staff',
      label: 'Staff & Teachers',
      icon: <Briefcase className="h-[18px] w-[18px]" />,
      permissions: ['staff.view', 'teachers.view'],
      section: 'academics',
    },
    {
      to: '/employees',
      label: 'Employees',
      icon: <BadgeCheck className="h-[18px] w-[18px]" />,
      permissions: ['employees.view', 'staff.view'],
      section: 'academics',
    },
    {
      to: '/attendance',
      label: 'Attendance',
      icon: <ClipboardCheck className="h-[18px] w-[18px]" />,
      permissions: ['attendance.view'],
      section: 'academics',
    },
    {
      to: '/subjects',
      label: 'Subjects',
      icon: <BookOpen className="h-[18px] w-[18px]" />,
      permissions: ['subjects.view', 'academic.view'],
      section: 'academics',
    },
    {
      to: '/classes',
      label: 'Classes',
      icon: <Layers className="h-[18px] w-[18px]" />,
      permissions: ['classes.view', 'academic.view'],
      section: 'academics',
    },
    {
      to: '/academic-years',
      label: 'Academic Years',
      icon: <CalendarRange className="h-[18px] w-[18px]" />,
      permissions: ['academic.view', 'classes.view'],
      section: 'academics',
    },
    {
      to: '/academic-calendar',
      label: 'Academic Calendar',
      icon: <CalendarDays className="h-[18px] w-[18px]" />,
      permissions: ['calendar.view', 'academic.view'],
      section: 'academics',
    },
    {
      to: '/examinations',
      label: 'Examinations',
      icon: <FileSpreadsheet className="h-[18px] w-[18px]" />,
      permissions: ['exams.view', 'results.view', 'academic.view'],
      section: 'academics',
    },
    {
      to: '/grading',
      label: 'Grading System',
      icon: <Award className="h-[18px] w-[18px]" />,
      permissions: ['grading.view', 'academic.view', 'classes.view'],
      section: 'academics',
    },
    {
      to: '/timetables',
      label: 'Timetables',
      icon: <CalendarClock className="h-[18px] w-[18px]" />,
      permissions: ['timetables.view', 'academic.view'],
      section: 'academics',
    },
    {
      to: '/admissions',
      label: 'Admissions',
      icon: <UserPlus className="h-[18px] w-[18px]" />,
      permissions: ['admissions.view'],
      badgeCount: pendingAdmissions,
      section: 'academics',
    },
    {
      to: '/profile',
      label: 'Profile',
      icon: <UserCircle className="h-[18px] w-[18px]" />,
      section: 'account',
    },
  ];

  const visibleNav = navItems.filter(
    (item) => !item.permissions || hasAnyPermission(item.permissions)
  );

  const overviewItems = visibleNav.filter((i) => i.section === 'overview');
  const academicItems = visibleNav.filter((i) => i.section === 'academics');
  const accountItems = visibleNav.filter((i) => i.section === 'account');

  const primaryRole = user?.roles?.[0]?.display_name ?? 'User';
  const currentTitle = PAGE_TITLES[location.pathname] ?? 'School Management System';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderLink = (item: NavItem) => {
    const count = item.badgeCount ?? 0;
    const badgeLabel = count > 99 ? '99+' : String(count);

    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={() => setSidebarOpen(false)}
        className={({ isActive }) =>
          `group relative flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
            isActive
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-950/30'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`
        }
      >
        <span className="flex items-center gap-3">
          <span className="relative inline-flex">
            {item.icon}
            {count > 0 && (
              <span
                aria-label={`${count} pending admissions`}
                className="absolute -top-2 -right-2.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-slate-950 shadow-sm"
              >
                {badgeLabel}
              </span>
            )}
          </span>
          <span>{item.label}</span>
        </span>
        {count > 0 && (
          <span className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white">
            {badgeLabel}
          </span>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50/90 text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform bg-slate-950 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 flex flex-col border-r border-slate-800/80 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">SMS Portal</p>
              <p className="text-[11px] text-slate-400">
                {window.desktopBridge ? 'Desktop Edition' : 'School Management'}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
          {overviewItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Overview
              </p>
              {overviewItems.map(renderLink)}
            </div>
          )}

          {academicItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                School Modules
              </p>
              {academicItems.map(renderLink)}
            </div>
          )}

          {accountItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Account
              </p>
              {accountItems.map(renderLink)}
            </div>
          )}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <Link
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className="mb-3 flex items-center gap-3 rounded-xl p-2 -mx-2 hover:bg-slate-900 transition-colors"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-sm font-semibold text-blue-300 ring-1 ring-blue-500/30">
              {user?.name?.charAt(0).toUpperCase() ?? 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.name}</p>
              <p className="truncate text-xs text-slate-400">{primaryRole}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-rose-600 hover:border-rose-600 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 backdrop-blur px-4 lg:px-8 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-base font-semibold text-slate-900 leading-tight">{currentTitle}</h2>
              <p className="hidden sm:block text-[11px] text-slate-500">
                {import.meta.env.VITE_APP_NAME || 'School Management System'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {window.desktopBridge && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 border border-indigo-100">
                <Monitor className="h-3.5 w-3.5" /> Desktop v{window.desktopBridge.appVersion}
              </span>
            )}
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 rounded-full bg-slate-100 hover:bg-blue-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-blue-700 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>{primaryRole}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
