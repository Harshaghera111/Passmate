import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScanLine, ArrowRightLeft, LogOut, Loader, ShieldCheck, Clock, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { subscribeAllPasses } from '../../services/passService';

const GuardHome: React.FC = () => {
  const { user: authUser, logout: authLogout } = useAuthStore();
  const navigate = useNavigate();

  const [exitsToday,   setExitsToday]   = useState(0);
  const [entriesToday, setEntriesToday] = useState(0);
  const [isLoading,    setIsLoading]    = useState(true);

  const handleLogout = async () => {
    try {
      await authLogout();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  // ── Real-time stats from Firestore (scoped to guard's hostel) ────────────
  useEffect(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const hostelId = authUser?.hostel || undefined;

    const unsub = subscribeAllPasses(
      (passes) => {
        const exits   = passes.filter(p => p.exitTime  && new Date(p.exitTime)  >= todayStart).length;
        const entries = passes.filter(p => p.entryTime && new Date(p.entryTime) >= todayStart).length;
        setExitsToday(exits);
        setEntriesToday(entries);
        setIsLoading(false);
      },
      hostelId,
      () => setIsLoading(false)
    );
    return unsub;
  }, [authUser?.hostel]);

  return (
    <div className="min-h-[calc(100vh-80px)] flex flex-col page-enter pb-6 max-w-3xl mx-auto">

      {/* ── Header Profile ── */}
      <div className="relative overflow-hidden rounded-[26px] bg-gradient-ink text-white p-4 sm:p-5 shadow-[0_24px_50px_-28px_rgba(20,17,43,0.8)] flex justify-between items-center gap-3">
        <div className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-amber-400/35 blur-[50px]" />
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-indigo-500/40 blur-[50px]" />
        <div className="relative flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 bg-gradient-to-br from-amber-400 to-orange-500 text-white rounded-2xl flex flex-shrink-0 items-center justify-center font-extrabold font-sora text-lg shadow-[0_12px_24px_-10px_rgba(245,158,11,0.8)] ring-1 ring-white/25">
            {authUser?.name?.[0]?.toUpperCase() ?? 'G'}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-200/70">On duty</p>
            <h1 className="font-extrabold font-sora text-lg leading-tight truncate">{authUser?.name ?? 'Guard'}</h1>
            <p className="text-[11px] text-indigo-100/65 font-semibold flex items-center gap-1.5 mt-0.5">
              <ShieldCheck size={11} /> Security Personnel{authUser?.hostel ? ` · ${authUser.hostel}` : ''}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="relative w-10 h-10 rounded-2xl bg-white/10 hover:bg-rose-500/30 border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-colors backdrop-blur"
          title="Logout"
        >
          <LogOut size={18} />
        </button>
      </div>

      {/* ── Giant Scan Button ── */}
      <div className="flex-1 flex flex-col justify-center items-center py-10">
        <div className="relative">
          <div className="absolute inset-[-22px] rounded-full bg-gradient-to-br from-indigo-500/25 via-fuchsia-500/20 to-rose-400/25 blur-2xl animate-pulse" />
          <button
            onClick={() => navigate('/guard/scanner')}
            className="relative w-64 h-64 md:w-80 md:h-80 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white flex flex-col items-center justify-center shadow-[0_30px_60px_-20px_rgba(99,102,241,0.75),inset_0_2px_0_rgba(255,255,255,0.35)] hover:scale-[1.04] active:scale-95 transition-all duration-300 group ring-8 ring-white/70"
          >
            {/* Animated rings */}
            <div className="absolute inset-0 rounded-full border-4 border-white/25 animate-ping" style={{ animationDuration: '3s' }} />
            <div className="absolute inset-0 rounded-full border-2 border-white/15 animate-ping" style={{ animationDuration: '3s', animationDelay: '1.5s' }} />
            <div className="absolute inset-3 rounded-full border border-white/15" />

            <ScanLine size={76} strokeWidth={1.5} className="mb-3 w-[76px] h-[76px] md:w-[92px] md:h-[92px] group-hover:scale-110 transition-transform duration-300 drop-shadow-lg" />
            <span className="font-extrabold font-sora text-[22px] md:text-[25px] tracking-[0.08em] drop-shadow-md">SCAN QR</span>
            <span className="text-indigo-100/80 text-[11.5px] font-bold mt-1.5 inline-flex items-center gap-1.5">
              <Sparkles size={11} /> Tap to open scanner
            </span>
          </button>
        </div>
        <p className="text-[11.5px] font-semibold text-text-muted mt-8 inline-flex items-center gap-1.5">
          <Clock size={12} /> Point at student's pass QR or enter Pass ID manually
        </p>
      </div>

      {/* ── Daily Stats ── */}
      <div className="grid grid-cols-2 gap-4 mt-auto">
        <div className="relative overflow-hidden rounded-[24px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 shadow-[0_16px_40px_-26px_rgba(76,29,149,0.35)]">
          <div className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-sky-400/20 blur-2xl" />
          <div className="relative">
            <div className="flex items-center justify-between mb-3">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(56,189,248,0.8)]">
                <ArrowRightLeft size={16} className="rotate-45" />
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-text-muted">Today</span>
            </div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-text-secondary">Exits Today</p>
            {isLoading ? (
              <Loader size={26} className="mt-2 animate-spin text-sky-400" />
            ) : (
              <p className="text-[38px] leading-none font-extrabold font-sora text-text-primary mt-1.5 tabular-nums">{exitsToday}</p>
            )}
          </div>
        </div>
        <div className="relative overflow-hidden rounded-[24px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 shadow-[0_16px_40px_-26px_rgba(76,29,149,0.35)]">
          <div className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-emerald-400/20 blur-2xl" />
          <div className="relative">
            <div className="flex items-center justify-between mb-3">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(16,185,129,0.8)]">
                <ArrowRightLeft size={16} className="-rotate-45" />
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-text-muted">Today</span>
            </div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-text-secondary">Entries Today</p>
            {isLoading ? (
              <Loader size={26} className="mt-2 animate-spin text-emerald-400" />
            ) : (
              <p className="text-[38px] leading-none font-extrabold font-sora text-text-primary mt-1.5 tabular-nums">{entriesToday}</p>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};

export default GuardHome;
