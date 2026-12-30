import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Plus, Clock, QrCode, ArrowRight, ShieldCheck,
  User, History as HistoryIcon, AlertTriangle,
  RefreshCw, WifiOff, Sparkles, MapPin, CalendarDays, KeyRound,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { subscribeStudentPasses, type GatePass } from '../../services/passService';
import StatCard from '../../components/ui/StatCard';
import StatusPill from '../../components/ui/StatusPill';
import { reasonLabel } from '../../utils/passUtils';

// ─── constants ────────────────────────────────────────────────────────────────

const STATUS_MAP: Record<string, any> = {
  pending:          'pending',
  parent_approved:  'pending',
  parent_rejected:  'rejected',
  approved:         'approved',
  rejected:         'rejected',
  active:           'active',
  returned:         'returned',
  expired:          'expired',
};

const TIMEOUT_MS = 8000; // 8 s before showing "taking longer than expected"

// ─── helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Good night';
}

function getFormattedDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day:     'numeric',
    month:   'long',
    year:    'numeric',
  });
}

// ─── skeleton components ──────────────────────────────────────────────────────

const SkeletonPulse: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`skeleton ${className}`} />
);

const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <SkeletonPulse className="h-56 w-full rounded-[26px]" />
        <div className="grid grid-cols-3 gap-4">
          <SkeletonPulse className="h-28 rounded-[22px]" />
          <SkeletonPulse className="h-28 rounded-[22px]" />
          <SkeletonPulse className="h-28 rounded-[22px]" />
        </div>
      </div>
      <div className="surface p-5 space-y-4">
        <SkeletonPulse className="h-5 w-32" />
        {[1, 2, 3].map(i => (
          <div key={i} className="flex gap-3">
            <SkeletonPulse className="w-9 h-9 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonPulse className="h-3 w-3/4" />
              <SkeletonPulse className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// ─── main component ───────────────────────────────────────────────────────────

type DataState = 'loading' | 'slow' | 'success' | 'empty' | 'error';

const StudentDashboard: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [passes,    setPasses]    = useState<GatePass[]>([]);
  const [dataState, setDataState] = useState<DataState>('loading');
  const [greeting,  setGreeting]  = useState(getGreeting());
  const [dateStr,   setDateStr]   = useState(getFormattedDate());
  const [retryCount, setRetryCount] = useState(0);

  const timeoutRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolvedRef = useRef(false);

  useEffect(() => {
    setGreeting(getGreeting());
    setDateStr(getFormattedDate());
  }, []);

  const clearPendingTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!user?.uid) return;

    resolvedRef.current = false;
    setDataState('loading');
    setPasses([]);

    timeoutRef.current = setTimeout(() => {
      if (!resolvedRef.current) {
        console.warn('[Dashboard] Firestore timeout — showing slow-network UI.');
        setDataState('slow');
      }
    }, TIMEOUT_MS);

    let unsub: (() => void) | undefined;
    try {
      unsub = subscribeStudentPasses(
        user.uid,
        (data) => {
          clearPendingTimeout();
          resolvedRef.current = true;
          setPasses(data);
          setDataState(data.length > 0 ? 'success' : 'empty');
        },
        (err: any) => {
          console.error('[Dashboard] Firestore error:', err?.code, err?.message);
          clearPendingTimeout();
          resolvedRef.current = true;
          setDataState('error');
        }
      );
    } catch (err) {
      console.error('[Dashboard] Failed to subscribe:', err);
      clearPendingTimeout();
      setDataState('error');
    }

    return () => {
      clearPendingTimeout();
      unsub?.();
    };
  }, [user?.uid, clearPendingTimeout, retryCount]);

  // ── Derived data ─────────────────────────────────────────────────────────────
  const activePass   = passes.find(p => ['active', 'approved'].includes(p.status));
  const pendingPass  = activePass ? null : passes.find(p => ['pending', 'parent_approved'].includes(p.status));
  const recentPasses = passes.slice(0, 4);
  const firstName    = user?.name?.split(' ')[0] ?? 'Student';

  const Header = (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm">
            <Sparkles size={11} className="text-fuchsia-500" /> Student Workspace
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-text-muted">
            <CalendarDays size={12} /> {dateStr}
          </span>
        </div>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
          {greeting}, <span className="text-gradient">{firstName}</span>
        </h1>
        <p className="text-text-secondary mt-1.5 text-sm">Here's your campus movement at a glance.</p>
      </div>
      <button
        onClick={() => navigate('/student/request/new')}
        className="btn btn-primary h-11 px-5 self-start sm:self-auto"
      >
        <Plus size={17} /> New Request
      </button>
    </div>
  );

  if (dataState === 'loading') {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        {Header}
        <DashboardSkeleton />
      </div>
    );
  }

  if (dataState === 'slow') {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        {Header}
        <div className="surface p-8 flex flex-col items-center gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-[0_14px_30px_-12px_rgba(245,158,11,0.8)]">
            <WifiOff size={28} />
          </div>
          <div>
            <h3 className="font-extrabold font-sora text-text-primary text-xl">Taking longer than expected…</h3>
            <p className="text-text-secondary text-sm mt-1.5 max-w-sm mx-auto">
              Your data is still loading. This may be due to a slow network. Please wait or try refreshing.
            </p>
          </div>
          <button onClick={() => setRetryCount(c => c + 1)} className="btn btn-primary px-6 h-11 text-sm">
            <RefreshCw size={15} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (dataState === 'error') {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        {Header}
        <div className="surface p-8 flex flex-col items-center gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_14px_30px_-12px_rgba(244,63,94,0.8)]">
            <AlertTriangle size={28} />
          </div>
          <div>
            <h3 className="font-extrabold font-sora text-text-primary text-xl">Failed to load data</h3>
            <p className="text-text-secondary text-sm mt-1.5 max-w-sm mx-auto">
              We couldn't fetch your passes. Please check your connection and try again.
            </p>
          </div>
          <button onClick={() => setRetryCount(c => c + 1)} className="btn btn-primary px-6 h-11 text-sm">
            <RefreshCw size={15} /> Retry
          </button>
        </div>
      </div>
    );
  }

  // ── Success / Empty ──────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {Header}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">

          {/* ── Active / Pending / Empty pass hero ── */}
          {activePass ? (
            <div
              onClick={() => navigate(`/student/pass/${activePass.id}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/student/pass/${activePass.id}`); }}
              className="group relative overflow-hidden rounded-[28px] p-6 sm:p-8 text-white cursor-pointer bg-gradient-ink shadow-[0_36px_80px_-30px_rgba(30,23,69,0.75)] hover:shadow-[0_40px_90px_-28px_rgba(99,102,241,0.65)] transition-all duration-300"
            >
              {/* Aurora glows */}
              <div className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-indigo-500/50 blur-[80px]" />
              <div className="pointer-events-none absolute -bottom-28 right-10 h-72 w-72 rounded-full bg-fuchsia-500/40 blur-[80px]" />
              <div className="pointer-events-none absolute top-0 right-1/3 h-48 w-48 rounded-full bg-sky-400/25 blur-[70px]" />
              <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />

              <div className="relative z-10 flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] border backdrop-blur-md ${
                      activePass.status === 'active'
                        ? 'bg-emerald-400/20 text-emerald-200 border-emerald-300/30'
                        : 'bg-white/15 text-white border-white/25'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${activePass.status === 'active' ? 'bg-emerald-300 animate-pulse' : 'bg-white'}`} />
                      {activePass.status === 'active' ? 'Currently Out' : 'Approved · Not Exited'}
                    </span>
                    <span className="rounded-full bg-black/30 backdrop-blur-md px-3 py-1 text-[10.5px] font-mono border border-white/15 text-white/80">
                      #{activePass.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-200/70 mb-1.5">Your live gate pass</p>
                  <h2 className="text-[30px] sm:text-[38px] font-extrabold font-sora leading-[1.05] tracking-[-0.03em]">
                    {activePass.status === 'active' ? 'You’re checked out.' : 'Gate Pass Ready.'}
                  </h2>
                  <p className="text-indigo-100/75 mt-2.5 mb-6 max-w-sm text-sm leading-relaxed">
                    {reasonLabel(activePass.reason)} · {activePass.destination || activePass.reasonDetail}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-2 text-[12.5px] font-bold bg-white/10 px-3.5 py-2 rounded-xl backdrop-blur-md border border-white/15">
                      <Clock size={14} className="text-fuchsia-200" />
                      Return by {format(activePass.expectedReturn, 'MMM d · h:mm a')}
                    </span>
                    <span className="inline-flex items-center gap-2 text-[12.5px] font-extrabold bg-white text-ink-900 px-4 py-2 rounded-xl shadow-lg group-hover:gap-3 transition-all">
                      Open QR pass <ArrowRight size={14} />
                    </span>
                  </div>
                </div>

                {/* Ticket stub QR */}
                <div className="relative flex-shrink-0">
                  <div className="w-[116px] h-[116px] rounded-[24px] bg-white p-3 flex flex-col items-center justify-center shadow-[0_20px_40px_-14px_rgba(0,0,0,0.6)] group-hover:scale-[1.04] group-hover:-rotate-2 transition-transform duration-300">
                    <QrCode size={66} className="text-ink-900" />
                    <span className="mt-1.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-900/60">Scan at gate</span>
                  </div>
                  <span className="absolute -left-[9px] top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full bg-bg-base" />
                </div>
              </div>
            </div>
          ) : pendingPass ? (
            <div
              onClick={() => navigate(`/student/pass/${pendingPass.id}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/student/pass/${pendingPass.id}`); }}
              className="group relative overflow-hidden rounded-[28px] bg-white/85 backdrop-blur-xl border border-amber-200/80 p-6 sm:p-7 cursor-pointer shadow-[0_20px_50px_-26px_rgba(245,158,11,0.55)] hover:-translate-y-0.5 hover:shadow-[0_28px_60px_-26px_rgba(245,158,11,0.65)] transition-all duration-300"
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-amber-50 via-orange-50/60 to-transparent" />
              <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-amber-300/30 blur-[60px]" />

              <div className="relative flex gap-4 items-start">
                <div className="w-[52px] h-[52px] rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white flex items-center justify-center flex-shrink-0 shadow-[0_14px_28px_-10px_rgba(245,158,11,0.85)] status-pending">
                  <Clock size={24} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <h3 className="text-xl font-extrabold font-sora text-text-primary tracking-tight">
                      {pendingPass.parentApproved === true ? 'Waiting for Warden' : 'Waiting for Parent Approval'}
                    </h3>
                    <span className="bg-amber-100 text-amber-700 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-[0.1em] ring-1 ring-amber-200/80">Pending</span>
                  </div>
                  <p className="text-text-secondary text-sm max-w-lg leading-relaxed">
                    {pendingPass.parentApproved === true
                      ? 'Your parent approved this request. It is now waiting for warden approval.'
                      : 'Tap to open this pass and share the secure approval link with your parent.'}
                  </p>

                  {/* Progress rail */}
                  <div className="mt-5 flex items-center gap-2 sm:gap-3">
                    <div className={`flex items-center gap-2 rounded-xl px-3 py-2 border text-xs font-bold ${
                      pendingPass.parentApproved === true
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}>
                      <ShieldCheck size={14} />
                      {pendingPass.parentApproved === true ? 'Parent Approved' : 'Parent Pending'}
                    </div>
                    <div className="w-6 h-[2px] rounded-full bg-amber-200" />
                    <div className={`flex items-center gap-2 rounded-xl px-3 py-2 border text-xs font-bold ${
                      pendingPass.status === 'parent_approved'
                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                        : 'bg-bg-muted/60 border-border text-text-muted'
                    }`}>
                      <Clock size={14} />
                      Warden Pending
                    </div>
                    <ArrowRight size={16} className="ml-auto text-amber-400 group-hover:translate-x-1 transition-transform hidden sm:block" />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-[28px] bg-white/85 backdrop-blur-xl border border-border/80 p-8 sm:p-10 text-center shadow-[0_20px_50px_-28px_rgba(76,29,149,0.35)]">
              <div className="pointer-events-none absolute inset-0 grid-overlay-ink opacity-70" />
              <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full bg-brand-400/20 blur-[70px]" />
              <div className="relative">
                <div className="w-[72px] h-[72px] icon-orb mx-auto mb-5 animate-float-plain">
                  <QrCode size={32} />
                </div>
                <h3 className="text-2xl font-extrabold font-sora text-text-primary tracking-tight mb-2">No Active Gate Pass</h3>
                <p className="text-text-secondary mb-7 max-w-sm mx-auto text-sm leading-relaxed">
                  {dataState === 'empty'
                    ? "You haven't requested any passes yet. Planning to head out?"
                    : "You don't have any active or pending passes. Planning to head out?"}
                </p>
                <button
                  onClick={() => navigate('/student/request/new')}
                  className="btn btn-primary h-12 px-8 text-[15px] group"
                >
                  <Plus size={18} />
                  <span>Request a Gate Pass</span>
                  <ArrowRight size={17} className="opacity-70 group-hover:translate-x-1 group-hover:opacity-100 transition-all" />
                </button>
                <p className="mt-4 text-[11px] font-semibold text-text-muted uppercase tracking-[0.14em]">Takes under 30 seconds</p>
              </div>
            </div>
          )}

          {/* ── Stats ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatCard label="Total Passes"    value={passes.length}                                                   icon={<HistoryIcon size={20} />} color="blue"  hint="All time" />
            <StatCard label="On-Time Returns" value={passes.filter(p => p.status === 'returned' && !p.isLate).length} icon={<ShieldCheck size={20} />} color="green" hint="Great record" />
            <div className="col-span-2 sm:col-span-1 relative overflow-hidden rounded-[22px] border border-border/80 bg-gradient-ink text-white p-5 flex flex-col justify-center shadow-[0_16px_36px_-20px_rgba(20,17,43,0.7)]">
              <div className="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-fuchsia-500/40 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full bg-indigo-500/40 blur-2xl" />
              <div className="relative">
                <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur border border-white/20 flex items-center justify-center mb-3">
                  <MapPin size={17} className="text-fuchsia-200" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-200/70">Your Room</p>
                <p className="font-extrabold font-sora text-xl tracking-tight mt-0.5">{user?.room ?? '—'}</p>
                <p className="text-[11.5px] text-indigo-100/65 mt-0.5 truncate">{user?.hostel ?? 'Hostel'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Recent Activity ── */}
        <div className="surface overflow-hidden flex flex-col">
          <div className="relative p-5 border-b border-border/70 flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
                <HistoryIcon size={15} />
              </span>
              <h3 className="font-extrabold font-sora text-text-primary tracking-tight">Recent Activity</h3>
            </div>
            <button onClick={() => navigate('/student/history')} className="text-[11.5px] font-extrabold text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded-full transition-colors">
              View All
            </button>
          </div>
          <div className="p-5 flex-1 relative">
            {recentPasses.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-bg-muted flex items-center justify-center text-text-muted">
                  <HistoryIcon size={22} />
                </div>
                <p className="text-sm text-text-muted">No passes yet.</p>
              </div>
            ) : (
              <div className="space-y-5 relative z-10">
                {recentPasses.length > 1 && <div className="absolute left-[17px] top-6 bottom-6 w-[2px] bg-gradient-to-b from-brand-200 via-border to-transparent z-0" />}
                {recentPasses.map((pass, idx) => (
                  <button
                    key={pass.id}
                    onClick={() => navigate(`/student/pass/${pass.id}`)}
                    className="relative flex gap-3.5 w-full text-left group"
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm ring-4 ring-white transition-transform group-hover:scale-105 z-10 ${
                      pass.status === 'returned' ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white' :
                      pass.status === 'rejected' ? 'bg-gradient-to-br from-rose-400 to-pink-600 text-white' :
                      pass.status === 'active' ? 'bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white' :
                      'bg-white border border-border text-text-muted'
                    }`}>
                      {pass.status === 'returned' ? <ShieldCheck size={15} /> :
                       pass.status === 'rejected' ? <span className="font-extrabold text-xs">✕</span> :
                       pass.status === 'active' ? <Clock size={15} /> :
                       <KeyRound size={14} />}
                    </div>
                    <div className="min-w-0 flex-1 pb-1">
                      <div className="flex justify-between items-start gap-2">
                        <p className="text-[13.5px] font-extrabold text-text-primary truncate group-hover:text-brand-700 transition-colors">
                          {reasonLabel(pass.reason)}
                        </p>
                        <span className="text-[10.5px] text-text-muted font-semibold whitespace-nowrap">{idx === 0 ? 'Latest' : ''}</span>
                      </div>
                      {pass.reasonDetail && <p className="text-[11.5px] text-text-secondary truncate mt-0.5">{pass.reasonDetail}</p>}
                      <p className="text-[11px] text-text-muted mt-1">{format(pass.createdAt, 'MMM d, h:mm a')}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        <StatusPill status={STATUS_MAP[pass.status] ?? pass.status} size="sm" />
                        {pass.parentApproved !== null && pass.parentApproved !== undefined && (
                          <StatusPill status={pass.parentApproved ? 'parent_approved' as any : 'parent_rejected' as any} size="sm" pulse={false} />
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          {recentPasses.length > 0 && (
            <div className="px-5 py-3 border-t border-border/70 bg-bg-muted/30 flex items-center justify-between text-[11px] font-semibold text-text-muted">
              <span>{passes.length} total pass{passes.length === 1 ? '' : 'es'}</span>
              <span className="inline-flex items-center gap-1"><User size={11} /> {user?.usn ?? ''}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
