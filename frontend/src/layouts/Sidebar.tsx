import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, FileText, History, Users, AlertTriangle,
  ScanLine, BarChart3, Settings, ScrollText, ShieldAlert, ChevronLeft,
  ChevronRight, LogOut, Plus, Sparkles
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';

interface NavItem { label: string; path: string; icon: React.ReactNode; }

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  student: [
    { label: 'Dashboard', path: '/student/dashboard', icon: <LayoutDashboard size={18} /> },
    { label: 'New Request', path: '/student/request/new', icon: <Plus size={18} /> },
    { label: 'My Passes', path: '/student/history', icon: <History size={18} /> },
  ],
  warden: [
    { label: 'Dashboard', path: '/warden/dashboard', icon: <LayoutDashboard size={18} /> },
    { label: 'Requests', path: '/warden/requests', icon: <FileText size={18} /> },
    { label: 'Students', path: '/warden/students', icon: <Users size={18} /> },
    { label: 'Emergency', path: '/warden/emergency', icon: <AlertTriangle size={18} /> },
  ],
  guard: [
    { label: 'Gate Home', path: '/guard/home', icon: <LayoutDashboard size={18} /> },
    { label: 'Scan QR', path: '/guard/scanner', icon: <ScanLine size={18} /> },
  ],
  admin: [
    { label: 'Analytics', path: '/admin/dashboard', icon: <BarChart3 size={18} /> },
    { label: 'Users', path: '/admin/users', icon: <Users size={18} /> },
    { label: 'Settings', path: '/admin/settings', icon: <Settings size={18} /> },
    { label: 'Logs', path: '/admin/logs', icon: <ScrollText size={18} /> },
    { label: 'Violations', path: '/admin/violations', icon: <ShieldAlert size={18} /> },
  ],
};

const ROLE_AVATAR_GRAD: Record<string, string> = {
  student: 'from-sky-400 to-indigo-500',
  warden: 'from-violet-400 to-fuchsia-500',
  guard: 'from-amber-400 to-orange-500',
  admin: 'from-rose-400 to-pink-600',
  parent: 'from-emerald-400 to-teal-500',
};

const ROLE_LABEL: Record<string, string> = {
  student: 'Student',
  warden: 'Warden',
  guard: 'Security Guard',
  admin: 'Administrator',
  parent: 'Parent',
};

const SparkMark: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M7 11H5.5A2.5 2.5 0 0 0 3 13.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M25 11h1.5a2.5 2.5 0 0 1 2.5 2.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M4 23.5V25a2.5 2.5 0 0 0 2.5 2.5H8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M24.5 27.5h1A2.5 2.5 0 0 0 28 25v-1.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M11.5 18.2l3.4 3.4 6.6-8" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Sidebar: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const navItems = NAV_BY_ROLE[user?.role || 'student'] || [];
  const initials = user?.name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'PM';
  const avatarGrad = ROLE_AVATAR_GRAD[user?.role || 'student'] || ROLE_AVATAR_GRAD.student;

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  return (
    <aside
      className={[
        'fixed left-0 top-0 h-full z-40 flex flex-col overflow-hidden text-white transition-all duration-300',
        'bg-gradient-ink border-r border-white/[0.06] shadow-[18px_0_60px_-30px_rgba(20,17,43,0.55)]',
        collapsed ? 'w-[76px]' : 'w-60',
      ].join(' ')}
    >
      {/* Aurora glows inside the sidebar */}
      <div className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-indigo-500/30 blur-[70px]" />
      <div className="pointer-events-none absolute top-1/3 -right-20 h-56 w-56 rounded-full bg-fuchsia-500/20 blur-[70px]" />
      <div className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-sky-500/15 blur-[70px]" />
      <div className="pointer-events-none absolute inset-0 grid-overlay opacity-40" />

      {/* Brand */}
      <div className={`relative flex items-center gap-3 h-[76px] px-5 flex-shrink-0 ${collapsed ? 'justify-center px-0' : ''}`}>
        <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 flex items-center justify-center flex-shrink-0 shadow-[0_10px_28px_-8px_rgba(139,92,246,0.8)] ring-1 ring-white/25">
          <SparkMark size={22} />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <span className="block font-sora font-extrabold text-[19px] tracking-tight leading-none">PassMate</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-200/60 mt-1">Campus access OS</span>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className={`relative flex-1 py-5 overflow-y-auto hide-scrollbar space-y-1 ${collapsed ? 'px-3' : 'px-3.5'}`}>
        {!collapsed && (
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">Workspace</p>
        )}
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => [
              'relative flex items-center gap-3 rounded-xl text-[13.5px] font-semibold transition-all duration-200 group',
              collapsed ? 'justify-center h-11 w-11 mx-auto' : 'px-3.5 py-3',
              isActive
                ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_12px_30px_-10px_rgba(139,92,246,0.85)] ring-1 ring-white/20'
                : 'text-white/55 hover:text-white hover:bg-white/[0.07]',
            ].join(' ')}
            title={collapsed ? item.label : ''}
          >
            {({ isActive }) => (
              <>
                <span className={`flex-shrink-0 transition-transform duration-200 ${isActive ? '' : 'group-hover:scale-110'}`}>{item.icon}</span>
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && isActive && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white/90 shadow-[0_0_10px_rgba(255,255,255,0.9)]" />
                )}
              </>
            )}
          </NavLink>
        ))}

        {/* Demo mode card */}
        {!collapsed && (
          <div className="mt-6 mx-1 rounded-2xl border border-white/10 bg-white/[0.05] backdrop-blur-md p-3.5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Demo mode
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/50">
              Sample passes &amp; approvals are shared live across every role.
            </p>
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className="relative flex-shrink-0 border-t border-white/[0.07] p-3 space-y-2">
        {!collapsed && user && (
          <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] border border-white/10 p-3">
            <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${avatarGrad} p-[2px] flex-shrink-0 shadow-lg`}>
              <div className="w-full h-full rounded-full bg-ink-900/70 flex items-center justify-center text-[11px] font-bold text-white">
                {initials}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-white truncate leading-tight">{user.name}</p>
              <p className="text-[10.5px] text-indigo-200/60 truncate mt-0.5">{ROLE_LABEL[user.role] || user.role}</p>
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" title="Online" />
          </div>
        )}
        <div className={`flex gap-1.5 ${collapsed ? 'flex-col items-center' : ''}`}>
          <button
            onClick={handleLogout}
            className={`flex items-center justify-center gap-2 rounded-xl text-[13px] font-semibold text-white/50 hover:text-rose-300 hover:bg-rose-500/10 transition-all duration-200 h-10 ${collapsed ? 'w-10' : 'flex-1'}`}
            title="Logout"
          >
            <LogOut size={15} />
            {!collapsed && <span>Logout</span>}
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex items-center justify-center w-10 h-10 rounded-xl text-white/40 hover:text-white hover:bg-white/[0.08] transition-all duration-200 flex-shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>
        {!collapsed && (
          <p className="pt-1 text-center text-[10px] font-medium tracking-wide text-white/25 flex items-center justify-center gap-1">
            <Sparkles size={10} /> PassMate demo · v2
          </p>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
