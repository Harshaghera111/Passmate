import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck, AlertCircle, Phone, KeyRound, ChevronLeft, ChevronRight,
  RefreshCw, Sparkles, GraduationCap, HeartHandshake, ScanLine, Settings,
  ArrowRight, Loader2, RotateCcw, CheckCircle2, Lock, Zap, Wifi,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import type { UserRole } from '../services/authService';
import { ROLE_HOME } from '../routes/ProtectedRoute';
import { demoApi } from '../lib/api';

// ─── Demo / test phone number (optional, for the mobile-OTP fallback) ─────────
const DEMO_PHONE = import.meta.env.VITE_DEMO_PHONE ?? '';

const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  parent:  'Parent / Guardian',
  warden:  'Warden',
  guard:   'Security Guard',
  admin:   'Admin',
};

interface DemoAccessItem {
  role: UserRole;
  label: string;
  persona: string;
  blurb: string;
  icon: React.ReactNode;
  grad: string;
  glow: string;
}

const DEMO_ACCESS: DemoAccessItem[] = [
  {
    role: 'student',
    label: 'Student',
    persona: 'Harsh Verma · A-204',
    blurb: 'Create requests, track passes',
    icon: <GraduationCap size={20} />,
    grad: 'from-sky-400 to-indigo-500',
    glow: 'shadow-sky-500/30',
  },
  {
    role: 'parent',
    label: 'Parent / Guardian',
    persona: 'Ramesh Verma',
    blurb: 'Review pending approvals',
    icon: <HeartHandshake size={20} />,
    grad: 'from-emerald-400 to-teal-500',
    glow: 'shadow-emerald-500/30',
  },
  {
    role: 'warden',
    label: 'Warden',
    persona: 'Dr. Ramesh Kumar',
    blurb: 'Approve passes, issue emergency passes',
    icon: <ShieldCheck size={20} />,
    grad: 'from-violet-500 to-fuchsia-500',
    glow: 'shadow-violet-500/30',
  },
  {
    role: 'guard',
    label: 'Security Guard',
    persona: 'Suresh Babu',
    blurb: 'Verify QR, mark exit & entry',
    icon: <ScanLine size={20} />,
    grad: 'from-amber-400 to-orange-500',
    glow: 'shadow-amber-500/30',
  },
  {
    role: 'admin',
    label: 'Admin',
    persona: 'System Admin',
    blurb: 'Users, analytics, logs & settings',
    icon: <Settings size={20} />,
    grad: 'from-rose-500 to-pink-600',
    glow: 'shadow-rose-500/30',
  },
];

// Deterministic QR-like matrix for the hero pass preview.
const QR_CELLS: number[] = [
  1,1,1,0,1,0,0,1,1,1,
  1,0,1,0,0,1,0,1,0,1,
  1,1,1,0,1,0,1,1,1,0,
  0,0,0,1,0,1,1,0,0,1,
  1,1,0,0,1,1,0,1,1,1,
  0,1,0,1,1,0,1,0,1,0,
  1,0,1,0,0,1,0,1,0,1,
  1,1,1,0,1,0,1,1,1,0,
  1,0,1,1,0,1,0,0,1,1,
  1,1,1,0,0,1,1,1,0,1,
];

const RECAPTCHA_ID = 'recaptcha-container';

const SparkMark: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M7 11H5.5A2.5 2.5 0 0 0 3 13.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M25 11h1.5a2.5 2.5 0 0 1 2.5 2.5V18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M4 23.5V25a2.5 2.5 0 0 0 2.5 2.5H8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M24.5 27.5h1A2.5 2.5 0 0 0 28 25v-1.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M11.5 18.2l3.4 3.4 6.6-8" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const defaultRole = (searchParams.get('role') as UserRole) || 'student';

  const [role, setRole]   = useState<UserRole>(defaultRole);
  const [phone, setPhone] = useState(DEMO_PHONE);
  const [otp, setOtp]     = useState('');
  const [name, setName]   = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [showOtpForm, setShowOtpForm] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const navigate = useNavigate();

  const {
    setupRecaptcha,
    teardownRecaptcha,
    resetOtpState,
    sendOtpCode,
    confirmOtpCode,
    demoLogin,
    demoLoading,
    demoRoleLoading,
    otpSent,
    otpLoading,
    error,
    clearError,
    isAuthenticated,
    user,
  } = useAuthStore();

  // ── Redirect if already authenticated ──────────────────────────────────────
  useEffect(() => {
    if (isAuthenticated && user) {
      const target = user.profileComplete === false
        ? '/complete-profile'
        : ROLE_HOME[user.role] ?? '/student/dashboard';
      navigate(target, { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  // ── Initialize reCAPTCHA only while the OTP form is open ───────────────────
  useEffect(() => {
    if (!showOtpForm) return;
    setupRecaptcha(RECAPTCHA_ID);
    return () => teardownRecaptcha();
  }, [showOtpForm, setupRecaptcha, teardownRecaptcha]);

  const reinitRecaptcha = () => {
    setupRecaptcha(RECAPTCHA_ID);
  };

  // ── One-click demo login ────────────────────────────────────────────────────
  const handleDemoLogin = async (demoRole: UserRole) => {
    if (demoLoading) return;
    clearError();
    const ok = await demoLogin(demoRole);
    if (ok) {
      const activeUser = useAuthStore.getState().user;
      const targetRole = activeUser?.role || demoRole;
      navigate(ROLE_HOME[targetRole] ?? '/student/dashboard', { replace: true });
    }
  };

  // ── Reset all demo data to its initial state ────────────────────────────────
  const handleResetDemo = async () => {
    if (resettingDemo || demoLoading) return;
    clearError();
    setResettingDemo(true);
    try {
      await demoApi.reset();
      setResetDone(true);
      toast.success('Demo data reset — every role is back to its starting state.');
      window.setTimeout(() => setResetDone(false), 2500);
    } catch (err: any) {
      toast.error(err?.message || 'Could not reset demo data.');
    } finally {
      setResettingDemo(false);
    }
  };

  // ── Send OTP ────────────────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return;
    const ok = await sendOtpCode(digits, role);
    if (ok) {
      setResendCooldown(60);
    } else {
      reinitRecaptcha();
    }
  };

  // ── Verify OTP ──────────────────────────────────────────────────────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    const ok = await confirmOtpCode(otp.trim(), role, {
      name: name.trim() || undefined,
    });
    if (ok) {
      const activeUser = useAuthStore.getState().user;
      const targetRole = activeUser?.role || role;
      if (activeUser?.profileComplete === false) {
        navigate('/complete-profile', { replace: true });
      } else {
        navigate(ROLE_HOME[targetRole] ?? '/student/dashboard', { replace: true });
      }
    }
  };

  // ── Resend OTP ──────────────────────────────────────────────────────────────
  const handleResend = async () => {
    if (resendCooldown > 0) return;
    clearError();
    setOtp('');
    resetOtpState();
    reinitRecaptcha();
    await new Promise(r => setTimeout(r, 100));
    const digits = phone.replace(/\D/g, '');
    const ok = await sendOtpCode(digits, role);
    if (ok) {
      setResendCooldown(60);
    } else {
      reinitRecaptcha();
    }
  };

  // ── Cooldown ticker ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // ── Go back to phone entry ──────────────────────────────────────────────────
  const handleBack = () => {
    clearError();
    setOtp('');
    resetOtpState();
    reinitRecaptcha();
  };

  return (
    <div className="min-h-screen bg-[#F7F5FF] flex selection:bg-brand-500/25 selection:text-ink-900">

      {/* ══════════════ Left · Aurora stage (desktop) ══════════════ */}
      <div className="hidden lg:flex w-[55%] relative overflow-hidden bg-ink-900 text-white p-10 xl:p-12 2xl:p-14 flex-col justify-between">
        {/* gradient canvas */}
        <div className="absolute inset-0 bg-[radial-gradient(120%_120%_at_0%_0%,#312E81_0%,#1E1B4B_38%,#0D0A20_78%)]" />
        <div className="aurora-blob -top-24 -left-24 h-[460px] w-[460px] bg-indigo-500/45" />
        <div className="aurora-blob top-1/3 -right-32 h-[420px] w-[420px] bg-fuchsia-500/35 [animation-delay:-5s]" />
        <div className="aurora-blob -bottom-28 left-1/4 h-[400px] w-[400px] bg-sky-400/25 [animation-delay:-9s]" />
        <div className="absolute inset-0 grid-overlay opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-transparent" />

        {/* Brand */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 ring-1 ring-white/30 shadow-[0_12px_30px_-8px_rgba(139,92,246,0.9)] flex items-center justify-center">
              <SparkMark size={24} />
            </div>
            <div>
              <span className="block text-[22px] font-extrabold font-sora tracking-tight leading-none">PassMate</span>
              <span className="block text-[10px] font-bold uppercase tracking-[0.22em] text-indigo-200/60 mt-1">Campus access OS</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] backdrop-blur-md px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Live demo
          </span>
        </div>

        {/* Hero copy + visual */}
        <div className="relative z-10 my-auto py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-200">
            <Sparkles size={12} className="text-fuchsia-300" /> Smart hostel gate passes
          </span>
          <h1 className="mt-6 text-[42px] xl:text-[50px] 2xl:text-[58px] font-extrabold font-sora leading-[1.04] tracking-[-0.035em]">
            Every campus exit,
            <br />
            <span className="font-serif-accent bg-gradient-to-r from-indigo-200 via-fuchsia-200 to-rose-200 bg-clip-text text-transparent pr-2 text-[1.1em]">
              beautifully
            </span>
            orchestrated.
          </h1>
          <p className="mt-5 text-[15.5px] text-indigo-100/70 max-w-md leading-relaxed">
            Paperless approvals, real-time tracking and instant QR exits — one shared workspace for students, parents, wardens and guards.
          </p>

          {/* Floating pass preview */}
          <div className="relative mt-10 h-[248px] max-w-[460px]">
            <div className="float-card absolute left-0 top-10 w-[310px] rounded-[26px] border border-white/15 bg-white/[0.09] backdrop-blur-2xl p-5 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-200/70">Gate Pass</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 border border-emerald-300/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Approved
                </span>
              </div>
              <div className="mt-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-sm font-extrabold text-white shadow-lg">HV</div>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold font-sora leading-tight">Harsh Verma</p>
                  <p className="text-[11px] text-indigo-100/60 font-mono mt-0.5">1DS22CS042 · A-204 · Cauvery</p>
                </div>
              </div>
              <div className="mt-4 flex items-end justify-between gap-4">
                <div className="space-y-1.5 text-[11px]">
                  <p className="text-indigo-100/50">Out time</p>
                  <p className="font-semibold text-white/90">Today · 6:30 PM</p>
                  <p className="text-indigo-100/50 pt-1">Return by</p>
                  <p className="font-semibold text-white/90">Today · 9:00 PM</p>
                </div>
                <div className="rounded-2xl bg-white p-2 shadow-xl">
                  <div className="grid grid-cols-10 gap-[2px]">
                    {QR_CELLS.map((on, i) => (
                      <span key={i} className={`h-[5px] w-[5px] rounded-[1px] ${on ? 'bg-ink-900' : 'bg-transparent'}`} />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Floating chips */}
            <div className="float-card absolute right-0 top-0 [animation-delay:-1.6s] rounded-2xl border border-white/15 bg-white/[0.1] backdrop-blur-xl px-4 py-3 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.6)]">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-emerald-400/20 border border-emerald-300/25 flex items-center justify-center text-emerald-300">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <p className="text-xs font-bold">Parent approved</p>
                  <p className="text-[10px] text-indigo-100/60">Magic link · no login</p>
                </div>
              </div>
            </div>

            <div className="float-card absolute right-0 bottom-0 [animation-delay:-3s] rounded-2xl border border-white/15 bg-white/[0.1] backdrop-blur-xl px-4 py-3 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.6)]">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/25 flex items-center justify-center text-amber-300">
                  <Zap size={16} />
                </span>
                <div>
                  <p className="text-xs font-bold">Gate verified · 0.4s</p>
                  <p className="text-[10px] text-indigo-100/60">Exit marked instantly</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer stats */}
        <div className="relative z-10 space-y-5">
          <div className="grid grid-cols-3 gap-3 max-w-md">
            {[
              { value: '50+', label: 'Campuses' },
              { value: '12s', label: 'Median approval' },
              { value: '0', label: 'Paper forms' },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-3">
                <p className="text-xl font-extrabold font-sora tracking-tight">{s.value}</p>
                <p className="text-[10.5px] font-medium text-indigo-100/55 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 text-[11.5px] font-medium text-indigo-200/60">
            <div className="flex -space-x-2">
              {[
                ['HV', 'from-sky-400 to-indigo-500'],
                ['RV', 'from-emerald-400 to-teal-500'],
                ['RK', 'from-violet-500 to-fuchsia-500'],
                ['SB', 'from-amber-400 to-orange-500'],
              ].map(([init, grad]) => (
                <span key={init} className={`w-7 h-7 rounded-full bg-gradient-to-br ${grad} ring-2 ring-ink-900 flex items-center justify-center text-[9px] font-extrabold text-white`}>
                  {init}
                </span>
              ))}
            </div>
            <p>Trusted by 50+ Top Colleges · one workspace for every POV</p>
          </div>
        </div>
      </div>

      {/* ══════════════ Right · Login panel ══════════════ */}
      <div className="relative flex-1 flex flex-col justify-center px-4 sm:px-10 xl:px-16 py-6 lg:py-10 overflow-hidden">
        <div className="pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-violet-300/30 blur-[110px]" />
        <div className="pointer-events-none absolute bottom-0 -left-24 h-80 w-80 rounded-full bg-sky-200/40 blur-[110px]" />

        {/* Mobile hero band */}
        <div className="lg:hidden relative overflow-hidden rounded-[28px] bg-ink-900 text-white p-6 mb-6 -mx-1">
          <div className="absolute inset-0 bg-[radial-gradient(120%_120%_at_0%_0%,#312E81_0%,#1E1B4B_40%,#0D0A20_85%)]" />
          <div className="absolute -top-16 -right-10 h-52 w-52 rounded-full bg-fuchsia-500/40 blur-3xl" />
          <div className="absolute inset-0 grid-overlay opacity-50" />
          <div className="relative z-10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 ring-1 ring-white/30 flex items-center justify-center">
              <SparkMark size={22} />
            </div>
            <div>
              <span className="block text-xl font-extrabold font-sora tracking-tight leading-none">PassMate</span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-200/60 mt-1">Campus access OS</span>
            </div>
          </div>
          <p className="relative z-10 mt-4 text-[22px] font-extrabold font-sora leading-tight tracking-tight">
            Every campus exit, <span className="font-serif-accent text-[1.15em] bg-gradient-to-r from-indigo-200 via-fuchsia-200 to-rose-200 bg-clip-text text-transparent">beautifully</span> orchestrated.
          </p>
        </div>

        <div className="relative z-10 w-full max-w-[480px] mx-auto space-y-5 page-enter">

          {/* Heading */}
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-brand-200/70 text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand-700 mb-3 shadow-sm backdrop-blur">
              <Sparkles size={12} className="text-fuchsia-500" /> Demo Mode · No OTP needed
            </div>
            <h2 className="text-[34px] leading-[1.1] font-extrabold font-sora text-text-primary tracking-[-0.03em]">
              Welcome to <span className="text-gradient">PassMate</span>
            </h2>
            <p className="text-text-secondary mt-2 text-[14.5px] leading-relaxed">
              Pick any role below to jump straight in with pre-loaded, live demo data.
            </p>
          </div>

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-700 animate-pop-in">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* ── One-click demo login ── */}
          <div className="relative rounded-[28px] bg-white/85 backdrop-blur-xl border border-white shadow-[0_30px_70px_-30px_rgba(76,29,149,0.45)] p-4 sm:p-5">
            {/* gradient top hairline */}
            <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/80 to-transparent" />
            <div className="flex items-center justify-between gap-2 px-1 mb-3">
              <div>
                <h3 className="text-[15px] font-extrabold font-sora text-text-primary leading-tight">One-Click Demo Login</h3>
                <p className="text-[11.5px] text-text-muted mt-0.5">No password, no OTP, no SMS — just pick a POV.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
              </span>
            </div>

            <div className="space-y-2">
              {DEMO_ACCESS.map((item) => {
                const loading = demoRoleLoading === item.role;
                const dimmed = demoLoading && !loading;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleDemoLogin(item.role)}
                    disabled={demoLoading}
                    className={[
                      'group relative w-full flex items-center gap-3.5 p-2.5 pr-3.5 rounded-2xl border border-border/80 bg-white text-left',
                      'hover:border-brand-300 hover:shadow-[0_18px_36px_-18px_rgba(99,102,241,0.55)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]',
                      'transition-all duration-300 disabled:cursor-not-allowed',
                      dimmed ? 'opacity-45' : 'opacity-100',
                    ].join(' ')}
                  >
                    <span className={`relative w-11 h-11 rounded-2xl bg-gradient-to-br ${item.grad} text-white flex items-center justify-center flex-shrink-0 shadow-lg ${item.glow} transition-transform duration-300 group-hover:scale-105 group-hover:rotate-[-4deg]`}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-[14px] font-extrabold text-text-primary tracking-tight">{item.label}</span>
                        <span className="hidden sm:inline text-[10.5px] font-semibold text-text-muted truncate">{item.persona}</span>
                      </span>
                      <span className="block text-[11.5px] text-text-muted truncate mt-0.5 sm:hidden">
                        {item.persona} · {item.blurb}
                      </span>
                      <span className="hidden sm:block text-[11.5px] text-text-muted truncate mt-0.5">{item.blurb}</span>
                    </span>
                    {loading ? (
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-brand-700 flex-shrink-0">
                        <Loader2 size={16} className="animate-spin" /> Signing in
                      </span>
                    ) : (
                      <span className="w-8 h-8 rounded-full border border-border bg-white flex items-center justify-center flex-shrink-0 text-text-muted group-hover:border-transparent group-hover:bg-gradient-to-br group-hover:from-indigo-500 group-hover:to-fuchsia-500 group-hover:text-white group-hover:shadow-md transition-all duration-300">
                        <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 px-1 pt-3.5 mt-3.5 border-t border-border/70">
              <p className="text-[11px] text-text-muted flex items-center gap-1.5">
                <Wifi size={12} className="text-emerald-500" /> Real-time demo data shared across every role.
              </p>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resettingDemo || demoLoading}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-text-secondary hover:text-brand-700 bg-bg-muted/70 hover:bg-brand-50 border border-transparent hover:border-brand-200 px-2.5 py-1.5 rounded-full transition-all disabled:opacity-50 flex-shrink-0"
                title="Restore the sample passes, users and settings to their initial state"
              >
                {resettingDemo
                  ? <Loader2 size={12} className="animate-spin" />
                  : resetDone
                    ? <CheckCircle2 size={12} className="text-emerald-600" />
                    : <RotateCcw size={12} />}
                {resettingDemo ? 'Resetting…' : resetDone ? 'Reset done' : 'Reset demo data'}
              </button>
            </div>
          </div>

          {/* Demo journey hint */}
          <div className="flex items-start gap-2.5 px-1 text-[11.5px] text-text-muted leading-relaxed">
            <span className="mt-0.5 w-5 h-5 rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white flex items-center justify-center flex-shrink-0">
              <Sparkles size={11} />
            </span>
            <p>
              <span className="font-bold text-text-secondary">Try the full loop:</span> submit as Student → approve as Parent → approve as Warden → scan as Guard. Everything updates live.
            </p>
          </div>

          {/* ── Mobile OTP fallback (collapsed by default) ── */}
          <div className="rounded-2xl border border-border/80 bg-white/60 backdrop-blur-sm overflow-hidden">
            <button
              type="button"
              onClick={() => { setShowOtpForm(v => !v); clearError(); }}
              className="w-full flex items-center justify-between px-4 py-3.5 text-[13px] font-bold text-text-secondary hover:text-text-primary transition-colors"
            >
              <span className="flex items-center gap-2"><Phone size={14} className="text-brand-500" /> Or sign in with Mobile OTP</span>
              <ChevronRight size={16} className={`transition-transform duration-300 ${showOtpForm ? 'rotate-90' : ''}`} />
            </button>

            {showOtpForm && (
              <div className="px-4 pb-5 pt-1 border-t border-border/70 space-y-4">
                {/* Invisible reCAPTCHA anchor — always mounted while the OTP form is open */}
                <div id={RECAPTCHA_ID} />

                {/* Role selector — disabled once OTP is sent */}
                <div className="pt-3 flex flex-wrap gap-2">
                  {(Object.entries(ROLE_LABELS) as [UserRole, string][]).map(([r, label]) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => { setRole(r); clearError(); }}
                      disabled={otpSent}
                      className={[
                        'px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
                        role === r
                          ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white border-transparent shadow-md'
                          : 'bg-white text-text-secondary border-border hover:bg-bg-muted',
                        otpSent ? 'opacity-40 cursor-not-allowed' : '',
                      ].join(' ')}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div>
                  <h3 className="text-lg font-bold font-sora text-text-primary">
                    {otpSent ? 'Enter OTP' : 'Mobile OTP Login'}
                  </h3>
                  <p className="text-text-muted mt-0.5 text-xs">
                    {otpSent
                      ? `6-digit code sent to +91 ${phone}. Valid for 10 minutes.`
                      : `Login as ${ROLE_LABELS[role]} via mobile OTP.`}
                  </p>
                </div>

                {!otpSent ? (
                  /* ── Step 1: Enter phone number ── */
                  <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
                    {role === 'student' && (
                      <div className="float-label-group">
                        <input
                          id="name"
                          type="text"
                          placeholder=" "
                          value={name}
                          onChange={e => setName(e.target.value)}
                        />
                        <label htmlFor="name">Full Name (optional for first-time)</label>
                      </div>
                    )}

                    <div>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted text-sm font-bold select-none pointer-events-none z-10">
                          +91
                        </span>
                        <input
                          id="phone"
                          type="tel"
                          inputMode="numeric"
                          placeholder="Mobile number"
                          value={phone}
                          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          className="w-full pl-12 pr-4 py-3 border border-border rounded-input text-sm focus:border-accent-primary focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.14)] transition-all bg-white font-mono tracking-wider"
                          maxLength={10}
                          required
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-text-muted pl-1">
                        {DEMO_PHONE
                          ? 'Demo number pre-filled — use for demo login'
                          : 'We will send a 6-digit verification code via SMS.'}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={otpLoading || phone.replace(/\D/g, '').length < 10}
                      className="btn btn-primary w-full h-12 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed flex justify-center items-center gap-2"
                    >
                      {otpLoading
                        ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Sending OTP...</>
                        : <><Phone size={16} /> Send OTP</>}
                    </button>
                  </form>
                ) : (
                  /* ── Step 2: Enter OTP ── */
                  <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={otpLoading}
                      className="flex items-center gap-1 text-sm text-text-secondary hover:text-accent-primary transition-colors disabled:opacity-50"
                    >
                      <ChevronLeft size={14} /> Change number
                    </button>

                    <div className="float-label-group">
                      <input
                        id="otp"
                        type="text"
                        inputMode="numeric"
                        placeholder=" "
                        value={otp}
                        onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        maxLength={6}
                        autoFocus
                        required
                        className="tracking-[0.5em] text-center font-mono text-lg"
                      />
                      <label htmlFor="otp">6-digit OTP</label>
                    </div>

                    <button
                      type="submit"
                      disabled={otpLoading || otp.length < 6}
                      className="btn btn-primary w-full h-12 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed flex justify-center items-center gap-2"
                    >
                      {otpLoading
                        ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Verifying...</>
                        : <><KeyRound size={16} /> Verify &amp; Login</>}
                    </button>

                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={otpLoading || resendCooldown > 0}
                      className="w-full flex items-center justify-center gap-1.5 text-sm text-text-secondary hover:text-accent-primary transition-colors disabled:opacity-50 pt-1"
                    >
                      <RefreshCw size={13} />
                      {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                    </button>
                  </form>
                )}

                {DEMO_PHONE && (
                  <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-xs text-amber-800 space-y-1">
                    <p className="font-bold uppercase tracking-wider text-[10px] text-amber-600 mb-2">OTP Test Number</p>
                    <p>
                      Phone: <span className="font-mono font-semibold">+91 {DEMO_PHONE}</span>
                      <span className="ml-2 text-amber-500">(pre-filled above)</span>
                    </p>
                    <p className="text-amber-600 mt-1">
                      Add this number as a <strong>test phone number</strong> in Firebase Console
                      with OTP <code className="bg-amber-100 px-1 rounded">123456</code> to skip real SMS.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-[11px] text-text-muted flex items-center justify-center gap-1.5">
            <Lock size={11} /> Secured by Firebase · Built for modern Indian campuses
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
