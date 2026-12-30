import React, { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2, ChevronLeft, XCircle, Loader,
  Clock, AlertTriangle, LogOut, LogIn, User, ShieldCheck,
  DoorOpen, Home, Sparkles,
} from 'lucide-react';
import { markExit, markEntry, getPass, type GatePass } from '../../services/passService';
import { useAuthStore } from '../../store/authStore';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { reasonLabel } from '../../utils/passUtils';
import toast from 'react-hot-toast';

// ─── Validation result categories ─────────────────────────────────────────────
type ValidState =
  | 'valid_exit'      // approved, not yet exited → can mark exit
  | 'valid_entry'     // active (already exited), not yet returned → can mark entry
  | 'already_out'     // active but trying exit again
  | 'already_returned'// returned — cannot act
  | 'expired'         // past expected return
  | 'not_approved'    // pending / rejected
  | 'not_found';      // no pass

interface VerifyResult {
  state: ValidState;
  pass: GatePass | null;
  message: string;
  color: 'green' | 'blue' | 'red' | 'amber';
}

function classify(pass: GatePass | null, rawReason?: string): VerifyResult {
  if (!pass) return { state: 'not_found', pass: null, message: 'Pass not found in the system.', color: 'red' };

  const now = new Date();

  if (pass.status === 'returned') {
    return { state: 'already_returned', pass, message: 'Student has already returned to campus.', color: 'amber' };
  }
  if (pass.status === 'expired') {
    return { state: 'expired', pass, message: 'This pass has expired and is no longer valid.', color: 'red' };
  }
  if (!['approved', 'active'].includes(pass.status)) {
    return { state: 'not_approved', pass, message: rawReason || `Pass status is "${pass.status}" — not approved yet.`, color: 'red' };
  }
  if (pass.status === 'active' && pass.exitTime) {
    // Student is out — can ALWAYS mark entry, even after expected return.
    // Returning late is not a reason to trap a student outside campus.
    const isLate = now > pass.expectedReturn;
    return {
      state: 'valid_entry',
      pass,
      message: isLate
        ? `Student is out since ${format(pass.exitTime, 'h:mm a')} and is past the expected return time (${format(pass.expectedReturn, 'MMM d, h:mm a')}). Mark entry — this will be recorded as LATE.`
        : `Student is currently out since ${format(pass.exitTime, 'h:mm a')}. Mark entry when returning.`,
      color: isLate ? 'amber' : 'blue',
    };
  }
  if (pass.status === 'active' && !pass.exitTime) {
    // Defensive: active status without exit timestamp — treat as exited now.
    return { state: 'valid_entry', pass, message: 'Student is marked out of campus. Mark entry when returning.', color: 'blue' };
  }
  if (now > pass.expectedReturn) {
    return { state: 'expired', pass, message: 'Pass has expired: current time is past the expected return time.', color: 'red' };
  }
  if (pass.status === 'approved' && !pass.exitTime) {
    // Student hasn't exited yet — can mark exit
    return { state: 'valid_exit', pass, message: 'Pass is valid. Ready to mark exit.', color: 'green' };
  }
  // Fallback
  return { state: 'not_approved', pass, message: 'Pass state could not be determined.', color: 'red' };
}

const HERO_THEME = {
  green: { grad: 'from-emerald-500 via-teal-500 to-cyan-500', glowA: 'bg-emerald-400/45', glowB: 'bg-cyan-400/30', orb: 'from-emerald-400 to-teal-500', ring: 'ring-emerald-400/30' },
  blue:  { grad: 'from-sky-500 via-indigo-500 to-violet-500', glowA: 'bg-sky-400/45', glowB: 'bg-violet-500/35', orb: 'from-sky-400 to-indigo-500', ring: 'ring-indigo-400/30' },
  red:   { grad: 'from-rose-500 via-red-500 to-orange-600', glowA: 'bg-rose-400/45', glowB: 'bg-orange-400/30', orb: 'from-rose-400 to-pink-600', ring: 'ring-rose-400/30' },
  amber: { grad: 'from-amber-500 via-orange-500 to-rose-500', glowA: 'bg-amber-400/45', glowB: 'bg-rose-400/30', orb: 'from-amber-400 to-orange-500', ring: 'ring-amber-400/30' },
} as const;

const LiveTimer: React.FC<{ targetDate: Date }> = ({ targetDate }) => {
  const compute = () => {
    const diff = targetDate.getTime() - Date.now();
    if (diff > 0) {
      return { text: `${formatDistanceToNowStrict(targetDate)} left`, overdue: false };
    }
    return { text: `${formatDistanceToNowStrict(targetDate)} overdue`, overdue: true };
  };
  const [state, setState] = useState(compute);

  useEffect(() => {
    const tick = () => setState(compute());
    tick();
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDate]);

  return (
    <span className={`ml-1 text-[11px] font-bold ${state.overdue ? 'text-rose-600' : 'text-amber-600/80'}`}>
      ({state.text})
    </span>
  );
};

const GuardVerifyPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [result,    setResult]    = useState<VerifyResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [pressedBtn, setPressedBtn] = useState<'exit' | 'entry' | null>(null);
  const [progress,   setProgress]   = useState(0);
  const [acting,     setActing]     = useState(false);
  const intervalRef = useRef<number | null>(null);

  // ── Load + validate pass ───────────────────────────────────────────────────
  useEffect(() => {
    if (!id) {
      setResult({ state: 'not_found', pass: null, message: 'No pass ID provided.', color: 'red' });
      setIsLoading(false);
      return;
    }

    const load = async () => {
      try {
        // Single fetch; classify() performs all validity checks deterministically.
        const fullPass = await getPass(id);
        setResult(classify(fullPass));
      } catch (err: any) {
        console.error('[GuardVerify] Error:', err);
        toast.error('Failed to verify pass.');
        setResult({ state: 'not_found', pass: null, message: 'Failed to load pass data.', color: 'red' });
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [id]);

  // ── Hold-to-confirm logic ─────────────────────────────────────────────────
  const handlePressStart = (type: 'exit' | 'entry') => {
    if (!result?.pass || acting) return;
    setPressedBtn(type);
    setProgress(0);
    intervalRef.current = window.setInterval(() => {
      setProgress(p => {
        if (p >= 100) {
          clearInterval(intervalRef.current!);
          completeAction(type);
          return 100;
        }
        return p + 6.66;
      });
    }, 100);
  };

  const handlePressEnd = () => {
    if (progress < 100) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setPressedBtn(null);
      setProgress(0);
    }
  };

  const completeAction = async (type: 'exit' | 'entry') => {
    if (!id || !result?.pass) return;
    setActing(true);
    try {
      if (type === 'exit') {
        await markExit(id, user?.uid);
        toast.success('✅ Exit marked successfully!');
      } else {
        await markEntry(id, user?.uid);
        const isLate = new Date() > result.pass.expectedReturn;
        if (isLate) {
          toast.success('⚠️ Entry marked — student returned LATE!', { duration: 4000 });
        } else {
          toast.success('✅ Entry marked — student has returned safely!');
        }
      }
      setTimeout(() => navigate('/guard/home'), 1200);
    } catch (err: any) {
      toast.error(err.message || `Failed to mark ${type}`);
      setPressedBtn(null);
      setProgress(0);
      setActing(false);
    }
  };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <ShieldCheck size={26} className="text-white" />
        </div>
        <Loader className="animate-spin text-brand-600" size={22} />
        <p className="text-text-muted text-[11px] font-extrabold uppercase tracking-[0.16em]">Verifying pass…</p>
      </div>
    );
  }

  if (!result) return null;

  const pass  = result.pass;
  const theme = HERO_THEME[result.color];
  const isActionable = result.state === 'valid_exit' || result.state === 'valid_entry';

  return (
    <div className="min-h-screen bg-bg-base flex flex-col page-enter max-w-lg mx-auto sm:border-x sm:border-border/70 relative">

      {/* ── Header Banner ── */}
      <div className={`relative overflow-hidden text-white px-6 pt-9 pb-24 rounded-b-[40px] flex-shrink-0 bg-gradient-to-br ${theme.grad} shadow-[0_28px_60px_-24px_rgba(20,17,43,0.55)]`}>
        <div className={`pointer-events-none absolute -top-16 -left-12 h-56 w-56 rounded-full blur-[70px] ${theme.glowA}`} />
        <div className={`pointer-events-none absolute -bottom-20 -right-10 h-56 w-56 rounded-full blur-[70px] ${theme.glowB}`} />
        <div className="pointer-events-none absolute inset-0 grid-overlay opacity-40" />

        <button
          onClick={() => navigate('/guard/home')}
          className="relative z-20 w-10 h-10 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 backdrop-blur flex items-center justify-center text-white transition-colors"
          aria-label="Back"
        >
          <ChevronLeft size={22} />
        </button>

        <div className="relative z-10 flex flex-col items-center mt-2 text-center">
          <div className="relative mb-3">
            <div className="absolute inset-0 rounded-[26px] bg-white/40 blur-xl" />
            <div className="relative w-[76px] h-[76px] rounded-[26px] bg-white/15 border border-white/25 backdrop-blur flex items-center justify-center shadow-lg ring-1 ring-white/20">
              {result.state === 'valid_exit'        && <CheckCircle2 size={42} className="drop-shadow-md" />}
              {result.state === 'valid_entry'       && <LogIn        size={42} className="drop-shadow-md" />}
              {result.state === 'already_returned'  && <CheckCircle2 size={42} className="drop-shadow-md opacity-80" />}
              {(result.state === 'expired' || result.state === 'not_approved' || result.state === 'not_found') && (
                <XCircle size={42} className="drop-shadow-md" />
              )}
              {result.state === 'already_out'       && <AlertTriangle size={42} className="drop-shadow-md" />}
            </div>
          </div>

          <h1 className="text-[22px] leading-tight font-extrabold font-sora tracking-[0.06em] drop-shadow-md">
            {result.state === 'valid_exit'       && 'VALID — READY TO EXIT'}
            {result.state === 'valid_entry'      && (new Date() > (pass?.expectedReturn ?? new Date(0)) ? 'LATE RETURN' : 'STUDENT IS OUT')}
            {result.state === 'already_returned' && 'ALREADY RETURNED'}
            {result.state === 'expired'          && 'PASS EXPIRED'}
            {result.state === 'not_approved'     && 'NOT APPROVED'}
            {result.state === 'not_found'        && 'PASS NOT FOUND'}
            {result.state === 'already_out'      && 'ALREADY EXITED'}
          </h1>
          <p className="text-white/85 text-[12.5px] font-medium mt-2 max-w-xs leading-relaxed">
            {result.message}
          </p>
        </div>
      </div>

      <div className="flex-1 px-5 sm:px-6 pb-8 -mt-14 relative z-20 flex flex-col overflow-y-auto">

        {/* ── Student Info Card ── */}
        {pass && (
          <div className="relative overflow-hidden rounded-[28px] bg-white/90 backdrop-blur-xl p-6 shadow-[0_30px_60px_-28px_rgba(76,29,149,0.5)] border border-border/80 flex flex-col items-center text-center">
            <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 h-44 w-44 rounded-full bg-brand-400/15 blur-[60px]" />
            <div className="relative">
              <div className="absolute inset-0 rounded-[22px] bg-indigo-400/35 blur-lg" />
              <div className={`relative w-[76px] h-[76px] rounded-[22px] bg-gradient-to-br ${theme.orb} flex items-center justify-center text-white text-3xl font-extrabold font-sora shadow-[0_18px_36px_-14px_rgba(20,17,43,0.45)] ring-4 ring-white`}>
                {pass.studentName?.[0]?.toUpperCase() ?? <User size={28} />}
              </div>
            </div>

            <h2 className="relative text-[22px] font-extrabold font-sora text-text-primary tracking-tight mt-4 leading-tight">
              {pass.studentName ?? '—'}
            </h2>
            <div className="relative flex items-center justify-center gap-2.5 mt-1.5 text-[12.5px] flex-wrap">
              <span className="font-mono font-bold text-text-secondary bg-bg-muted/80 px-2 py-0.5 rounded-md">{pass.usn ?? '—'}</span>
              <span className="w-1 h-1 rounded-full bg-border-strong" />
              <span className="font-extrabold text-brand-700">Room {pass.room ?? '—'}</span>
            </div>

            {/* Details grid */}
            <div className="relative w-full bg-bg-muted/60 mt-5 rounded-2xl p-4 text-left border border-border/70 space-y-3">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-sm">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted mb-1">Reason</p>
                  <p className="font-extrabold text-text-primary text-[13px] leading-snug">{reasonLabel(pass.reason)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted mb-1">Hostel</p>
                  <p className="font-extrabold text-text-primary text-[13px] leading-snug">{pass.hostel ?? '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted mb-1">Out Time</p>
                  <p className="font-extrabold text-text-primary text-[13px]">{format(pass.outTime, 'MMM d, h:mm a')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-700 mb-1">Return By</p>
                  <p className="font-extrabold text-amber-700 text-[13px]">
                    {format(pass.expectedReturn, 'MMM d, h:mm a')}
                    {(result.state === 'valid_exit' || result.state === 'valid_entry') && (
                      <LiveTimer targetDate={pass.expectedReturn} />
                    )}
                  </p>
                </div>
              </div>

              {/* Exit time if already exited */}
              {pass.exitTime && (
                <div className="border-t border-border/70 pt-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-sky-700 mb-1">Exited Campus At</p>
                  <p className="font-extrabold text-sky-700 flex items-center gap-1.5 text-[13px]">
                    <DoorOpen size={14} />
                    {format(pass.exitTime, 'MMM d, h:mm a')}
                  </p>
                </div>
              )}

              {/* Entry time if returned */}
              {pass.entryTime && (
                <div className="border-t border-border/70 pt-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-emerald-700 mb-1">Returned At</p>
                  <p className={`font-extrabold flex items-center gap-1.5 text-[13px] ${pass.isLate ? 'text-rose-600' : 'text-emerald-700'}`}>
                    <Home size={14} />
                    {format(pass.entryTime, 'MMM d, h:mm a')}
                    {pass.isLate && ' ⚠️ LATE'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Action Buttons (hold-to-confirm) ── */}
        {isActionable && pass && (
          <div className="mt-auto pt-6 space-y-4">
            <p className="text-center text-[11px] font-extrabold text-text-muted uppercase tracking-[0.16em] inline-flex items-center justify-center gap-1.5 w-full">
              <Sparkles size={12} className="text-fuchsia-500" /> Hold button to confirm
            </p>

            {/* MARK EXIT — shown when student hasn't exited yet */}
            {result.state === 'valid_exit' && (
              <button
                onMouseDown={() => handlePressStart('exit')}
                onMouseUp={handlePressEnd}
                onMouseLeave={handlePressEnd}
                onTouchStart={(e) => { e.preventDefault(); handlePressStart('exit'); }}
                onTouchEnd={handlePressEnd}
                disabled={acting}
                style={{ '--hold-progress': pressedBtn === 'exit' ? `${progress}%` : '0%' } as React.CSSProperties}
                className={`w-full h-20 rounded-[22px] font-extrabold font-sora text-xl tracking-[0.08em] text-white flex items-center justify-center gap-3 transition-all uppercase hold-progress overflow-hidden relative select-none ring-1 ring-white/25
                  ${pressedBtn === 'exit' ? 'scale-[0.98] shadow-none' : 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_22px_44px_-18px_rgba(99,102,241,0.85)] hover:-translate-y-0.5'}
                  ${acting ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <span className="relative z-10 flex items-center gap-3">
                  <LogOut size={26} />
                  MARK EXIT
                </span>
              </button>
            )}

            {/* MARK ENTRY — shown when student is out */}
            {result.state === 'valid_entry' && (
              <button
                onMouseDown={() => handlePressStart('entry')}
                onMouseUp={handlePressEnd}
                onMouseLeave={handlePressEnd}
                onTouchStart={(e) => { e.preventDefault(); handlePressStart('entry'); }}
                onTouchEnd={handlePressEnd}
                disabled={acting}
                style={{ '--hold-progress': pressedBtn === 'entry' ? `${progress}%` : '0%' } as React.CSSProperties}
                className={`w-full h-20 rounded-[22px] font-extrabold font-sora text-xl tracking-[0.08em] text-white flex items-center justify-center gap-3 transition-all uppercase hold-progress overflow-hidden relative select-none ring-1 ring-white/25
                  ${pressedBtn === 'entry' ? 'scale-[0.98] shadow-none' : 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 shadow-[0_22px_44px_-18px_rgba(16,185,129,0.85)] hover:-translate-y-0.5'}
                  ${acting ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <span className="relative z-10 flex items-center gap-3">
                  <LogIn size={26} />
                  MARK ENTRY
                </span>
              </button>
            )}

            <p className="text-center text-[11.5px] font-semibold text-text-muted">
              <Clock size={11} className="inline mr-1" />
              Current time: {format(new Date(), 'h:mm:ss a')}
            </p>
          </div>
        )}

        {/* Non-actionable state: go back button */}
        {!isActionable && (
          <div className="mt-auto pt-6">
            <button
              onClick={() => navigate('/guard/home')}
              className="btn btn-secondary w-full h-13 min-h-[52px] text-[15px] font-extrabold rounded-2xl"
            >
              <ChevronLeft size={19} /> Back to Scanner
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default GuardVerifyPage;
