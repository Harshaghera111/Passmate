import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import MobileNav from './MobileNav';
import { useAuthStore } from '../store/authStore';

const AppShell: React.FC = () => {
  const { isAuthenticated, authLoading, user } = useAuthStore();

  // 1️⃣ While Firebase Auth is resolving, show a full-page loader — do NOT redirect yet
  if (authLoading) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-ink-900 z-50 overflow-hidden">
        <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-indigo-500/30 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-fuchsia-500/25 blur-[100px]" />
        <div className="relative flex flex-col items-center gap-6">
          <div className="relative">
            <div className="absolute inset-0 rounded-[22px] bg-gradient-to-br from-indigo-400 to-fuchsia-500 blur-xl opacity-60 animate-pulse" />
            <div className="relative w-[72px] h-[72px] rounded-[22px] bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-2xl ring-1 ring-white/25">
              <svg width="38" height="38" viewBox="0 0 32 32" fill="none" className="text-white">
                <path d="M7 11H5.5A2.5 2.5 0 0 0 3 13.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M25 11h1.5a2.5 2.5 0 0 1 2.5 2.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M4 23.5V25a2.5 2.5 0 0 0 2.5 2.5H8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M24.5 27.5h1A2.5 2.5 0 0 0 28 25v-1.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M11.5 18.2l3.4 3.4 6.6-8" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
          <div className="text-center">
            <p className="font-sora font-bold text-white text-lg tracking-tight">PassMate</p>
            <p className="text-xs font-medium text-indigo-200/60 mt-1 animate-pulse tracking-wide">Verifying your session…</p>
          </div>
        </div>
      </div>
    );
  }

  // 2️⃣ Auth resolved — not authenticated → redirect to login
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;

  // 3️⃣ Authenticated but profile not yet complete → redirect to profile form
  if (user.profileComplete === false) return <Navigate to="/complete-profile" replace />;

  // 4️⃣ Authenticated — render shell
  return (
    <div className="relative flex h-screen bg-bg-base overflow-hidden">
      {/* Ambient aurora backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[420px] w-[420px] rounded-full bg-indigo-400/10 blur-[110px]" />
        <div className="absolute top-1/3 -right-32 h-[420px] w-[420px] rounded-full bg-fuchsia-400/10 blur-[110px]" />
        <div className="absolute -bottom-40 left-1/3 h-[380px] w-[380px] rounded-full bg-sky-400/10 blur-[110px]" />
      </div>

      {/* Sidebar — desktop only */}
      <div className="hidden md:flex relative z-40">
        <Sidebar />
      </div>

      {/* Main */}
      <div className="relative flex-1 flex flex-col min-w-0 md:ml-60 transition-all duration-300">
        <TopBar />
        <main className="flex-1 overflow-y-auto pb-24 md:pb-8">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-6 page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <MobileNav />
    </div>
  );
};

export default AppShell;
