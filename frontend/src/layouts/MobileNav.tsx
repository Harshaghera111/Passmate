import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Plus, History, FileText, Users, ScanLine, BarChart3, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '../store/authStore';

const NAV_BY_ROLE: Record<string, { label: string; path: string; icon: React.ReactNode }[]> = {
  student: [
    { label: 'Home', path: '/student/dashboard', icon: <LayoutDashboard size={20} /> },
    { label: 'Request', path: '/student/request/new', icon: <Plus size={20} /> },
    { label: 'History', path: '/student/history', icon: <History size={20} /> },
  ],
  warden: [
    { label: 'Home', path: '/warden/dashboard', icon: <LayoutDashboard size={20} /> },
    { label: 'Requests', path: '/warden/requests', icon: <FileText size={20} /> },
    { label: 'Students', path: '/warden/students', icon: <Users size={20} /> },
    { label: 'Emergency', path: '/warden/emergency', icon: <AlertTriangle size={20} /> },
  ],
  guard: [
    { label: 'Home', path: '/guard/home', icon: <LayoutDashboard size={20} /> },
    { label: 'Scan', path: '/guard/scanner', icon: <ScanLine size={20} /> },
  ],
  admin: [
    { label: 'Analytics', path: '/admin/dashboard', icon: <BarChart3 size={20} /> },
    { label: 'Users', path: '/admin/users', icon: <Users size={20} /> },
  ],
};

const MobileNav: React.FC = () => {
  const { user } = useAuthStore();
  const items = NAV_BY_ROLE[user?.role || 'student'] || [];

  return (
    <nav className="fixed bottom-3 left-3 right-3 z-40 md:hidden mobile-nav">
      <div className="mx-auto max-w-md flex items-center justify-around gap-1 rounded-2xl border border-white/60 bg-white/80 backdrop-blur-2xl shadow-[0_18px_50px_-16px_rgba(76,29,149,0.45)] px-2 py-1.5">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => [
              'flex-1 flex flex-col items-center gap-0.5 py-2 rounded-xl text-[10px] font-bold tracking-wide transition-all duration-200',
              isActive
                ? 'text-white bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_8px_20px_-8px_rgba(139,92,246,0.8)]'
                : 'text-text-muted hover:text-text-primary',
            ].join(' ')}
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

export default MobileNav;
