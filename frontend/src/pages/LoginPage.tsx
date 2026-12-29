import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck, QrCode, AlertCircle, Phone, KeyRound, ChevronLeft, ChevronRight,
  RefreshCw, Sparkles, GraduationCap, HeartHandshake, ScanLine, Settings,
  ArrowRight, Loader2, RotateCcw, CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import type { UserRole } from '../services/authService';
import { ROLE_HOME } from '../routes/ProtectedRoute';
import { demoApi } from '../lib/api';

// ─── Demo / test phone number (optional, for the mobile-OTP fallback) ─────────
// For development/testing: add +917620981982 / OTP 123456 to Firebase Console
// → Authentication → Sign-in method → Phone → Test phone numbers
// In production: leave DEMO_PHONE as '' so users type their own number.
// ─────────────────────────────────────────────────────────────────────────────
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
  iconWrap: string;
}

const DEMO_ACCESS: DemoAccessItem[] = [
  {
    role: 'student',
    label: 'Student',
    persona: 'Harsh Verma · A-204',
    blurb: 'Create requests, track passes',
    icon: <GraduationCap size={20} />,
    iconWrap: 'bg-blue-50 text-blue-600 border-blue-100',
  },
  {
    role: 'parent',
    label: 'Parent / Guardian',
    persona: 'Ramesh Verma',
    blurb: 'Review pending approvals',
    icon: <HeartHandshake size={20} />,
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  },
  {
    role: 'warden',
    label: 'Warden',
    persona: 'Dr. Ramesh Kumar',
    blurb: 'Approve passes, issue emergency passes',
    icon: <ShieldCheck size={20} />,
    iconWrap: 'bg-purple-50 text-purple-600 border-purple-100',
  },
  {
    role: 'guard',
    label: 'Security Guard',
    persona: 'Suresh Babu',
    blurb: 'Verify QR, mark exit & entry',
    icon: <ScanLine size={20} />,
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-100',
  },
  {
    role: 'admin',
    label: 'Admin',
    persona: 'System Admin',
    blurb: 'Users, analytics, logs & settings',
    icon: <Settings size={20} />,
    iconWrap: 'bg-red-50 text-red-600 border-red-100',
  },
];

const RECAPTCHA_ID = 'recaptcha-container';

const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const defaultRole = (searchParams.get('role') as UserRole) || 'student';

  const [role, setRole]   = useState<UserRole>(defaultRole);
  const [phone, setPhone] = useState(DEMO_PHONE);
  const [otp, setOtp]     = useState('');
  const [name, setName]   = useState('');
  const [resendCooldown, setResendCooldown] = useState(0); // seconds remaining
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
  // The reCAPTCHA anchor element only exists when the OTP form is expanded.
  // Initializing it before that throws auth/argument-error and crashes the
  // whole page, so tie setup to the form's visibility.
  useEffect(() => {
    if (!showOtpForm) return;
    setupRecaptcha(RECAPTCHA_ID);
    return () => teardownRecaptcha();
  }, [showOtpForm, setupRecaptcha, teardownRecaptcha]);

  // Re-initialize reCAPTCHA when going back to phone step
  // (reCAPTCHA is consumed after each sendOtp call)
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
      setResendCooldown(60); // start 60-second cooldown only on success
    } else {
      reinitRecaptcha(); // reCAPTCHA is consumed on failure — reset it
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
      // First-time user: profile not yet complete → redirect to profile form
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
    <div className="min-h-screen bg-bg-base flex selection:bg-accent-primary selection:text-white">

      {/* ── Left hero panel ── */}
      <div className="hidden lg:flex w-[45%] bg-gradient-hero p-12 text-white flex-col justify-between relative overflow-hidden">
        <div className="absolute top-0 left-0 w-[800px] h-[800px] bg-white/5 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-[#10B981]/10 rounded-full blur-3xl translate-x-1/3 translate-y-1/3" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl backdrop-blur-md flex items-center justify-center">
            <QrCode size={24} className="text-white" />
          </div>
          <span className="text-2xl font-bold font-sora">PassMate</span>
        </div>

        <div className="relative z-10 space-y-6 my-auto">
          <h1 className="text-5xl font-extrabold font-sora leading-[1.1] tracking-tight">
            Smart Hostel<br />Gate Pass<br />Management
          </h1>
          <p className="text-blue-100 text-lg max-w-md leading-relaxed">
            Paperless approvals. Real-time tracking. Instant QR exits.<br />
            Built for modern Indian campuses.
          </p>

          <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-5 rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-emerald-400/20 rounded-full flex items-center justify-center flex-shrink-0 border border-emerald-400/30">
                <ShieldCheck size={24} className="text-emerald-300" />
              </div>
              <div>
                <p className="text-white font-bold font-sora">Pass Approved</p>
                <p className="text-blue-100 text-xs mt-0.5">Verified at gate · 2:45 PM</p>
              </div>
              <div className="ml-auto bg-emerald-500/20 text-emerald-300 text-[10px] px-2 py-1 rounded font-bold uppercase tracking-wider border border-emerald-500/30">
                Active
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-sm text-blue-200 font-medium">
          <div className="flex -space-x-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="w-8 h-8 rounded-full bg-white/20 border-2 border-[#2F6FED] backdrop-blur-sm" />
            ))}
          </div>
          <p>Trusted by 50+ Top Colleges</p>
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-24 py-10 relative overflow-hidden">
        <div className="w-full max-w-md mx-auto space-y-5 page-enter">

          {/* Logo (mobile only) */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-2">
            <div className="w-12 h-12 bg-gradient-hero rounded-xl shadow-lg flex items-center justify-center">
              <QrCode size={28} className="text-white" />
            </div>
            <span className="text-3xl font-extrabold text-text-primary font-sora tracking-tight">PassMate</span>
          </div>

          {/* Heading */}
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-bold uppercase tracking-wider text-accent-primary mb-3">
              <Sparkles size={12} /> Demo Mode · No OTP needed
            </div>
            <h2 className="text-3xl font-bold font-sora text-text-primary">
              Welcome to PassMate
            </h2>
            <p className="text-text-muted mt-1 text-sm">
              Pick any role below to jump straight in with pre-loaded demo data.
            </p>
          </div>

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 animate-in slide-in-from-top-2 duration-200">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* ── One-click demo login ── */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-xl shadow-blue-900/5 border border-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold font-sora text-text-primary leading-tight">One-Click Demo Login</h3>
                <p className="text-[11px] text-text-muted mt-0.5">No password, no OTP, no SMS — just pick a POV.</p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 flex-shrink-0">
                Demo
              </span>
            </div>

            <div className="space-y-2">
              {DEMO_ACCESS.map((item) => {
                const loading = demoRoleLoading === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleDemoLogin(item.role)}
                    disabled={demoLoading}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-border bg-white hover:border-accent-primary/40 hover:bg-blue-50/40 active:scale-[0.99] transition-all text-left disabled:opacity-60 disabled:cursor-not-allowed group"
                  >
                    <span className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${item.iconWrap}`}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-text-primary">{item.label}</span>
                      <span className="block text-[11px] text-text-muted truncate">
                        {item.persona} · {item.blurb}
                      </span>
                    </span>
                    {loading
                      ? <Loader2 size={18} className="animate-spin text-accent-primary flex-shrink-0" />
                      : <ArrowRight size={16} className="text-text-muted group-hover:text-accent-primary group-hover:translate-x-0.5 transition-all flex-shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border">
              <p className="text-[11px] text-text-muted">Real-time demo data shared across every role.</p>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resettingDemo || demoLoading}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary hover:text-accent-primary transition-colors disabled:opacity-50 flex-shrink-0"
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

          {/* ── Mobile OTP fallback (collapsed by default) ── */}
          <div className="rounded-2xl border border-border bg-white/70">
            <button
              type="button"
              onClick={() => { setShowOtpForm(v => !v); clearError(); }}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
            >
              <span className="flex items-center gap-2"><Phone size={14} /> Or sign in with Mobile OTP</span>
              <ChevronRight size={16} className={`transition-transform ${showOtpForm ? 'rotate-90' : ''}`} />
            </button>

            {showOtpForm && (
              <div className="px-4 pb-5 pt-1 border-t border-border space-y-4">

                {/* Invisible reCAPTCHA anchor — always mounted while the OTP
                    form is open so it survives phone → OTP → change-number. */}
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
                        'px-3 py-1.5 rounded-full text-xs font-semibold border transition-all',
                        role === r
                          ? 'bg-accent-primary text-white border-accent-primary shadow-sm'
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

                    {/* Phone input with +91 prefix */}
                    <div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm font-semibold select-none pointer-events-none z-10">
                          +91
                        </span>
                        <input
                          id="phone"
                          type="tel"
                          inputMode="numeric"
                          placeholder="Mobile number"
                          value={phone}
                          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          className="w-full pl-12 pr-4 py-3 border border-border rounded-input text-sm focus:border-accent-primary focus:outline-none focus:shadow-[0_0_0_3px_rgba(47,111,237,0.1)] transition-all bg-white font-mono tracking-wider"
                          maxLength={10}
                          required
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-text-muted pl-1">
                        {DEMO_PHONE
                          ? '💡 Demo number pre-filled — use for demo login'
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

                    {/* Back to phone */}
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={otpLoading}
                      className="flex items-center gap-1 text-sm text-text-secondary hover:text-accent-primary transition-colors disabled:opacity-50"
                    >
                      <ChevronLeft size={14} /> Change number
                    </button>

                    {/* 6-digit OTP input */}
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
              </div>
            )}
          </div>

          {/* Demo phone hint — only shown in dev/demo mode when a phone is pre-configured */}
          {DEMO_PHONE && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-xs text-amber-800 space-y-1">
              <p className="font-bold uppercase tracking-wider text-[10px] text-amber-600 mb-2">🔬 OTP Test Number</p>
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
      </div>
    </div>
  );
};

export default LoginPage;
