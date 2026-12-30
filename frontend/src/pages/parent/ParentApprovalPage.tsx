import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  CheckCircle2, XCircle, Clock, ShieldCheck, Loader, AlertCircle, LogOut, Mail,
  ArrowRight, History, RotateCcw, Sparkles, HeartHandshake, CalendarDays, MapPin, Ticket,
} from 'lucide-react';
import type { GatePass } from '../../services/passService';
import { passApi, demoApi, type DemoParentRequest } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import toast from 'react-hot-toast';

const REASON_LABELS: Record<string, string> = {
  home_visit: 'Home Visit',
  medical: 'Medical',
  personal: 'Personal Work',
  event: 'College Event',
  other: 'Other',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Awaiting parent',
  parent_approved: 'Approved — awaiting warden',
  parent_rejected: 'Rejected by parent',
  approved: 'Approved — ready to exit',
  active: 'Currently out of campus',
  returned: 'Returned to campus',
  rejected: 'Rejected by warden',
  expired: 'Expired',
};

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200/80',
  parent_approved: 'bg-sky-50 text-sky-700 border-sky-200/80',
  parent_rejected: 'bg-rose-50 text-rose-700 border-rose-200/80',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  active: 'bg-sky-50 text-sky-700 border-sky-200/80',
  returned: 'bg-teal-50 text-teal-700 border-teal-200/80',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200/80',
  expired: 'bg-slate-100 text-slate-600 border-slate-200/80',
};

const ParentPortalBackdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen relative flex items-center justify-center p-4 py-10 overflow-hidden">
    {/* Aurora dark backdrop */}
    <div className="pointer-events-none absolute inset-0 bg-gradient-ink" />
    <div className="pointer-events-none absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-indigo-600/40 blur-[110px]" />
    <div className="pointer-events-none absolute -bottom-40 -right-24 h-[440px] w-[440px] rounded-full bg-fuchsia-600/35 blur-[110px]" />
    <div className="pointer-events-none absolute top-1/3 right-1/4 h-64 w-64 rounded-full bg-rose-500/25 blur-[90px]" />
    <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />
    <div className="relative w-full max-w-xl page-enter">{children}</div>
  </div>
);

const ParentApprovalPage: React.FC = () => {
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const passId = paramId || searchParams.get('id') || '';
  const token = searchParams.get('token') || '';

  const { isAuthenticated, logout, user } = useAuthStore();
  const [pass, setPass]         = useState<GatePass | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionDone, setActionDone] = useState(false);
  const [decision, setDecision] = useState<'approved' | 'rejected' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Demo parent portal (sample requests for the signed-in demo parent)
  const isDemoParent = isAuthenticated && user?.role === 'parent' && (user?.isDemo === true || user?.uid === 'demo-parent');
  const [demoRequests, setDemoRequests] = useState<DemoParentRequest[]>([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const loadDemoRequests = useCallback(async () => {
    setDemoLoading(true);
    try {
      const res = await demoApi.parentRequests();
      setDemoRequests(res.requests ?? []);
    } catch {
      setDemoRequests([]);
    } finally {
      setDemoLoading(false);
    }
  }, []);

  useEffect(() => {
    if (passId || !isDemoParent) return;
    loadDemoRequests();
  }, [passId, isDemoParent, loadDemoRequests]);

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      await demoApi.reset();
      toast.success('Demo data reset — sample request restored.');
      await loadDemoRequests();
    } catch (err: any) {
      toast.error(err?.message || 'Could not reset demo data.');
    } finally {
      setResettingDemo(false);
    }
  };

  const toGatePass = (p: any) => ({
    ...p,
    outTime: p.outTime ? new Date(p.outTime) : new Date(),
    expectedReturn: p.expectedReturn ? new Date(p.expectedReturn) : new Date(),
    parentApprovedAt: p.parentApprovedAt ? new Date(p.parentApprovedAt) : undefined,
    createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
  }) as GatePass;

  const refreshPass = async () => {
    if (!passId || !token) return;
    try {
      const p = await passApi.getParentPass(passId, token);
      setPass(toGatePass(p));
    } catch {
      // If the refresh itself fails, keep the current state visible.
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!passId) { setIsLoading(false); return; }

    if (!token) {
      setLoadError('This approval link is missing its security token. Please open the complete link shared by your ward.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    passApi.getParentPass(passId, token)
      .then((p: any) => {
        if (cancelled) return;
        setPass(toGatePass(p));
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message || 'We could not verify this approval link.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [passId, token]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleDecision = async (approve: boolean) => {
    if (!passId || !pass || !token) return;
    setActionLoading(true);
    try {
      await passApi.parentApprove(passId, token, approve ? 'approve' : 'reject');
      setDecision(approve ? 'approved' : 'rejected');
      setActionDone(true);
      toast.success(approve ? 'Pass approved by parent!' : 'Pass rejected by parent.');
    } catch (err: any) {
      const msg: string = err?.message || 'Failed to submit decision';
      toast.error(msg);
      // 409 conflict (token consumed / already responded elsewhere): reload the
      // latest pass state so the UI reflects the recorded decision.
      if (/already|responded|expired|invalid|used/i.test(msg)) {
        await refreshPass();
      }
    } finally {
      setActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <ShieldCheck size={28} className="text-white" />
        </div>
        <Loader className="animate-spin text-brand-600" size={22} />
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-text-muted">Verifying approval link…</p>
      </div>
    );
  }

  // ── Parent portal landing (no passId in URL) ──────────────────────────────
  if (!passId) {
    const awaiting = demoRequests.filter((r) => r.awaitingParent && r.approvalPath);
    const history  = demoRequests.filter((r) => !(r.awaitingParent && r.approvalPath));

    return (
      <ParentPortalBackdrop>
        <div className="relative overflow-hidden rounded-[32px] bg-white/95 backdrop-blur-xl shadow-[0_40px_90px_-30px_rgba(20,17,43,0.75)] border border-white/50">
          <div className="relative overflow-hidden bg-gradient-ink p-7 pb-10 text-white text-center">
            <div className="pointer-events-none absolute -top-16 -left-12 h-48 w-48 rounded-full bg-indigo-500/50 blur-[60px]" />
            <div className="pointer-events-none absolute -bottom-20 -right-12 h-48 w-48 rounded-full bg-fuchsia-500/45 blur-[60px]" />
            <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />
            <div className="relative">
              <div className="relative w-16 h-16 mx-auto mb-3">
                <div className="absolute inset-0 rounded-[22px] bg-emerald-400/40 blur-xl" />
                <div className="relative w-full h-full rounded-[22px] bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 flex items-center justify-center shadow-[0_16px_32px_-12px_rgba(16,185,129,0.8)] ring-1 ring-white/30">
                  <HeartHandshake size={30} className="text-white" />
                </div>
              </div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-indigo-200/70 mb-1.5">PassMate</p>
              <h1 className="text-[26px] font-extrabold font-sora tracking-[-0.02em] leading-tight">Parent Portal</h1>
              <p className="text-indigo-100/70 text-[12.5px] mt-1.5">Review and approve your ward's gate pass requests</p>
            </div>
          </div>

          {isDemoParent ? (
            <div className="p-5 sm:p-7 space-y-5 -mt-5 relative">
              <div className="relative rounded-[24px] bg-white/95 backdrop-blur border border-border/80 shadow-[0_20px_40px_-24px_rgba(76,29,149,0.35)] p-4 sm:p-5 space-y-4">
                {/* Pending requests */}
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-extrabold font-sora text-text-primary text-left flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-70 animate-ping" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
                    </span>
                    Pending Approvals
                  </h2>
                  {demoLoading
                    ? <Loader size={16} className="animate-spin text-brand-600" />
                    : <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200/80">
                        {awaiting.length} pending
                      </span>}
                </div>

                {demoLoading && demoRequests.length === 0 ? (
                  <div className="rounded-2xl border border-border/80 bg-bg-muted/60 p-6 text-center text-sm text-text-muted">
                    <Loader size={22} className="animate-spin text-brand-600 mx-auto mb-2" />
                    Loading demo requests…
                  </div>
                ) : awaiting.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border-strong bg-bg-muted/40 p-5 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center mx-auto mb-3 shadow-[0_12px_24px_-10px_rgba(16,185,129,0.8)]">
                      <CheckCircle2 size={22} />
                    </div>
                    <p className="font-extrabold font-sora text-text-primary text-sm">No requests waiting for you</p>
                    <p className="text-xs text-text-muted mt-1.5 leading-relaxed max-w-xs mx-auto">
                      Log in as <strong className="text-text-secondary">Student</strong> to create a new request, or reset the demo data to bring back the sample request.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 text-left">
                    {awaiting.map((r) => (
                      <div key={r.id} className="relative overflow-hidden rounded-[22px] border border-amber-200/70 bg-gradient-to-br from-amber-50/90 via-white to-white p-4 space-y-3">
                        <div className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-amber-300/25 blur-2xl" />
                        <div className="relative flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center font-extrabold font-sora text-lg flex-shrink-0 shadow-[0_10px_20px_-10px_rgba(99,102,241,0.8)] ring-1 ring-white/40">
                              {(r.studentName || 'S')[0]}
                            </div>
                            <div className="min-w-0">
                              <p className="font-extrabold font-sora text-text-primary text-[15px] truncate">{r.studentName || 'Student'}</p>
                              <p className="text-[11px] text-text-muted font-mono truncate">{r.usn} · Room {r.room}</p>
                            </div>
                          </div>
                          <span className="text-[9.5px] font-extrabold uppercase tracking-[0.1em] px-2.5 py-1 rounded-full bg-amber-100/80 text-amber-700 border border-amber-200/80 flex-shrink-0">
                            Awaiting you
                          </span>
                        </div>

                        <div className="relative bg-white/90 rounded-2xl border border-border/70 p-3.5 text-sm space-y-1.5">
                          <p className="font-extrabold text-text-primary flex items-center gap-1.5">
                            <Ticket size={13} className="text-brand-600" /> {REASON_LABELS[r.reason] ?? r.reason}
                          </p>
                          <p className="text-text-secondary text-[12.5px] leading-relaxed">{r.reasonDetail}</p>
                          {r.outTime && r.expectedReturn && (
                            <p className="text-[11px] font-semibold text-text-muted pt-1.5 flex items-center gap-1.5 flex-wrap">
                              <CalendarDays size={11} />
                              {format(new Date(r.outTime), 'MMM d, h:mm a')} <ArrowRight size={10} /> {format(new Date(r.expectedReturn), 'MMM d, h:mm a')}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => navigate(r.approvalPath!)}
                          className="btn btn-primary relative w-full h-11 text-[13.5px] flex items-center justify-center gap-2"
                        >
                          Review &amp; Respond <ArrowRight size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* History */}
              {history.length > 0 && (
                <div className="space-y-2.5 text-left rounded-[24px] bg-white/90 backdrop-blur border border-border/80 p-4 sm:p-5 shadow-[0_16px_36px_-26px_rgba(76,29,149,0.35)]">
                  <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-text-muted flex items-center gap-1.5">
                    <History size={12} /> Pass History
                  </h3>
                  <div className="space-y-2">
                    {history.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg-muted/50 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[13px] font-extrabold text-text-primary truncate">{REASON_LABELS[r.reason] ?? r.reason}</p>
                          <p className="text-[11px] text-text-muted truncate">{r.reasonDetail}</p>
                        </div>
                        <span className={`text-[9.5px] font-extrabold uppercase tracking-[0.08em] px-2.5 py-1 rounded-full border flex-shrink-0 text-center ${STATUS_STYLES[r.status] ?? 'bg-slate-100 text-slate-600 border-slate-200/80'}`}>
                          {STATUS_LABELS[r.status] ?? r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Demo tip */}
              <div className="rounded-2xl bg-gradient-ink text-white p-4 text-xs text-indigo-100/80 text-left space-y-1.5 shadow-[0_20px_40px_-24px_rgba(20,17,43,0.7)]">
                <p className="font-extrabold font-sora text-white flex items-center gap-1.5 text-[13px]">
                  <Sparkles size={13} className="text-amber-300" /> Demo tip
                </p>
                <p className="leading-relaxed">
                  Requests appear here live. Approve one, sign out, then log in as <strong className="text-white">Warden</strong> to approve it
                  and as <strong className="text-white">Security Guard</strong> to mark the exit.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleResetDemo}
                  disabled={resettingDemo || demoLoading}
                  className="btn btn-secondary flex-1 h-11 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {resettingDemo ? <Loader size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                  {resettingDemo ? 'Resetting…' : 'Reset demo data'}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-secondary flex-1 h-11 text-xs flex items-center justify-center gap-1.5 !text-rose-600 hover:!border-rose-200 hover:!bg-rose-50"
                >
                  <LogOut size={14} /> Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 sm:p-8 space-y-5 text-center -mt-5 relative">
              <div className="rounded-[26px] bg-white/95 backdrop-blur border border-border/80 shadow-[0_20px_40px_-24px_rgba(76,29,149,0.35)] p-6 space-y-4">
                <div className="w-16 h-16 mx-auto rounded-[22px] icon-orb">
                  <Clock size={30} />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold font-sora text-text-primary tracking-tight">No Active Pass Request Open</h2>
                  <p className="text-text-secondary text-sm mt-2 leading-relaxed">
                    When your ward requests a gate pass, open the approval link they share with you (sent to your registered email) to review and respond.
                  </p>
                </div>
                <div className="p-4 bg-bg-muted/60 rounded-2xl border border-border/70 text-xs text-text-secondary text-left space-y-1.5">
                  <p className="font-extrabold text-text-primary text-[12px] uppercase tracking-[0.1em]">How approvals work</p>
                  <p>1. Student creates an out-pass request.</p>
                  <p>2. You receive a unique approval link from your ward.</p>
                  <p>3. Open the link to review and approve or decline — no login needed.</p>
                </div>
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn btn-secondary w-full h-11 text-sm flex items-center justify-center gap-2"
                  >
                    <LogOut size={16} /> Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="btn btn-primary w-full h-11 text-sm"
                  >
                    Go to Login
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </ParentPortalBackdrop>
    );
  }

  // ── Invalid / expired link state ──────────────────────────────────────────
  if (!pass) {
    return (
      <ParentPortalBackdrop>
        <div className="relative overflow-hidden rounded-[32px] bg-white/95 backdrop-blur-xl shadow-[0_40px_90px_-30px_rgba(20,17,43,0.75)] border border-white/50 p-8 text-center">
          <div className="w-16 h-16 mx-auto rounded-[22px] bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_16px_32px_-12px_rgba(244,63,94,0.8)] mb-4">
            <AlertCircle size={30} />
          </div>
          <h1 className="text-[22px] font-extrabold font-sora text-text-primary tracking-tight">Approval Link Not Valid</h1>
          <p className="text-text-secondary mt-2 max-w-sm mx-auto text-sm leading-relaxed">
            {loadError || 'The approval link may be invalid or expired.'}
          </p>
          <p className="text-text-muted mt-3 max-w-sm mx-auto text-xs leading-relaxed">
            Ask your ward to open the pass in PassMate and share a fresh approval link with you.
          </p>
        </div>
      </ParentPortalBackdrop>
    );
  }

  const now = new Date();
  const isExpired = now > pass.expectedReturn;
  const isAlreadyResponded = pass.parentApproved !== null && pass.parentApproved !== undefined;
  const isAwaitingParent = pass.status === 'pending' && !isAlreadyResponded && !isExpired;
  const reasonLabel = REASON_LABELS[pass.reason] ?? pass.reason;

  return (
    <ParentPortalBackdrop>
      <div className="relative overflow-hidden rounded-[32px] bg-white/95 backdrop-blur-xl shadow-[0_40px_90px_-30px_rgba(20,17,43,0.75)] border border-white/50">

        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-ink p-7 pb-14 text-white text-center">
          <div className="pointer-events-none absolute -top-16 -left-12 h-48 w-48 rounded-full bg-indigo-500/50 blur-[60px]" />
          <div className="pointer-events-none absolute -bottom-20 -right-12 h-48 w-48 rounded-full bg-fuchsia-500/45 blur-[60px]" />
          <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />
          <div className="relative">
            <button
              onClick={() => { if (isDemoParent) navigate('/parent/approve'); else navigate(-1); }}
              className="absolute left-0 top-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80 hover:text-white transition-colors"
              aria-label="Back"
            >
              <ArrowRight size={16} className="rotate-180" />
            </button>
            <div className="relative w-14 h-14 mx-auto mb-3">
              <div className="absolute inset-0 rounded-[20px] bg-indigo-400/45 blur-xl" />
              <div className="relative w-full h-full rounded-[20px] bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_16px_32px_-12px_rgba(99,102,241,0.8)] ring-1 ring-white/30">
                <ShieldCheck size={26} className="text-white" />
              </div>
            </div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-indigo-200/70 mb-1.5">PassMate</p>
            <h1 className="text-[24px] font-extrabold font-sora tracking-[-0.02em] leading-tight">Parent Approval</h1>
            <p className="text-indigo-100/70 text-[12.5px] mt-1">Review your ward's gate pass request</p>
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-5 -mt-8 relative">

          {/* Student Info */}
          <div className="rounded-[24px] bg-white/95 backdrop-blur border border-border/80 shadow-[0_20px_40px_-24px_rgba(76,29,149,0.35)] p-4 flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center font-extrabold font-sora text-2xl shadow-[0_12px_24px_-10px_rgba(99,102,241,0.85)] ring-2 ring-white flex-shrink-0">
              {pass.studentName?.[0] ?? 'S'}
            </div>
            <div className="min-w-0">
              <p className="font-extrabold font-sora text-text-primary text-lg leading-tight truncate">{pass.studentName}</p>
              <p className="text-text-muted text-[11.5px] font-mono mt-0.5 truncate">{pass.usn} · Room {pass.room}</p>
              {pass.hostel && (
                <p className="text-text-muted text-[11.5px] mt-0.5 flex items-center gap-1">
                  <MapPin size={11} /> {pass.hostel}
                </p>
              )}
            </div>
            <span className="ml-auto text-[9.5px] font-extrabold uppercase tracking-[0.1em] px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200/70 flex-shrink-0">
              Pass request
            </span>
          </div>

          {/* Pass Details */}
          <div className="rounded-[24px] bg-bg-muted/50 border border-border/70 p-4 sm:p-5 space-y-3.5 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/90 border border-border/70 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted flex items-center gap-1 mb-1">
                  <Clock size={11} className="text-brand-600" /> Out Time
                </p>
                <p className="font-extrabold font-sora text-text-primary text-[14px] leading-snug">{format(pass.outTime, 'MMM d, h:mm a')}</p>
              </div>
              <div className="rounded-2xl bg-white/90 border border-amber-200/70 p-3.5">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-700 flex items-center gap-1 mb-1">
                  <Clock size={11} /> Expected Return
                </p>
                <p className="font-extrabold font-sora text-amber-700 text-[14px] leading-snug">{format(pass.expectedReturn, 'MMM d, h:mm a')}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/90 border border-border/70 p-3.5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted mb-1">Reason · {reasonLabel}</p>
              <p className="font-bold text-text-primary text-[13.5px] leading-relaxed">{pass.reasonDetail}</p>
            </div>
          </div>

          {/* Action / Result */}
          {actionDone ? (
            <div className={`rounded-[24px] p-6 text-center border-2 ${decision === 'approved' ? 'bg-emerald-50 border-emerald-200/80' : 'bg-rose-50 border-rose-200/80'}`}>
              <div className={`w-16 h-16 mx-auto rounded-[22px] text-white flex items-center justify-center mb-3 shadow-lg ${decision === 'approved' ? 'bg-gradient-to-br from-emerald-400 to-teal-500 shadow-emerald-500/30' : 'bg-gradient-to-br from-rose-400 to-pink-600 shadow-rose-500/30'}`}>
                {decision === 'approved' ? <CheckCircle2 size={32} /> : <XCircle size={32} />}
              </div>
              <h2 className="text-xl font-extrabold font-sora text-text-primary tracking-tight mb-1">
                {decision === 'approved' ? 'Pass Approved!' : 'Pass Rejected'}
              </h2>
              <p className="text-[13px] text-text-secondary leading-relaxed max-w-xs mx-auto">
                {decision === 'approved'
                  ? "The warden will receive this decision. Your ward's safety is our priority."
                  : 'The hostel has been notified of your rejection.'}
              </p>
            </div>
          ) : isAlreadyResponded ? (
            <div className={`rounded-[24px] p-5 text-center border-2 ${pass.parentApproved ? 'bg-emerald-50 border-emerald-200/80' : 'bg-rose-50 border-rose-200/80'}`}>
              <div className={`w-[52px] h-[52px] mx-auto rounded-2xl text-white flex items-center justify-center mb-2.5 shadow-sm ${pass.parentApproved ? 'bg-gradient-to-br from-emerald-400 to-teal-500' : 'bg-gradient-to-br from-rose-400 to-pink-600'}`}>
                {pass.parentApproved ? <CheckCircle2 size={26} /> : <XCircle size={26} />}
              </div>
              <p className="font-extrabold text-text-primary text-[14.5px]">
                You have already {pass.parentApproved ? 'approved' : 'rejected'} this pass.
              </p>
            </div>
          ) : isExpired ? (
            <div className="rounded-[24px] p-5 text-center border-2 bg-slate-50 border-slate-200/80">
              <div className="w-[52px] h-[52px] mx-auto rounded-2xl bg-gradient-to-br from-slate-300 to-slate-500 text-white flex items-center justify-center mb-2.5 shadow-sm">
                <Clock size={24} />
              </div>
              <p className="font-extrabold text-text-primary text-[14.5px]">This request has expired.</p>
              <p className="text-[13px] text-text-secondary mt-1 leading-relaxed">No action is needed. Ask your ward to submit a new request.</p>
            </div>
          ) : !isAwaitingParent ? (
            <div className="rounded-[24px] p-5 text-center border-2 bg-slate-50 border-slate-200/80">
              <div className="w-[52px] h-[52px] mx-auto rounded-2xl bg-gradient-to-br from-slate-300 to-slate-500 text-white flex items-center justify-center mb-2.5 shadow-sm">
                <AlertCircle size={24} />
              </div>
              <p className="font-extrabold text-text-primary text-[14.5px]">This request is no longer awaiting parent approval.</p>
              <p className="text-[13px] text-text-secondary mt-1 capitalize">Current status: {pass.status.replace('_', ' ')}</p>
            </div>
          ) : (
            <div className="flex gap-3">
              <button
                onClick={() => handleDecision(false)}
                disabled={actionLoading}
                className="flex-1 h-[58px] rounded-2xl bg-white text-rose-600 font-extrabold font-sora text-[16px] border-2 border-rose-200 hover:bg-rose-50 hover:border-rose-300 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {actionLoading ? <Loader className="animate-spin" size={19} /> : <XCircle size={19} />}
                Reject
              </button>
              <button
                onClick={() => handleDecision(true)}
                disabled={actionLoading}
                className="flex-1 h-[58px] rounded-2xl btn-success !rounded-2xl !text-[16px] font-extrabold font-sora !h-[58px] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {actionLoading ? <Loader className="animate-spin" size={19} /> : <CheckCircle2 size={19} />}
                Approve
              </button>
            </div>
          )}

          {pass.parentApproved === false && pass.status === 'parent_rejected' && (
            <p className="text-center text-[11.5px] text-text-muted flex items-center justify-center gap-1.5">
              <Mail size={12} /> The student and warden have been notified of your decision.
            </p>
          )}

          {isDemoParent && (
            <button
              type="button"
              onClick={() => navigate('/parent/approve')}
              className="btn btn-primary w-full h-11 text-sm flex items-center justify-center gap-2"
            >
              Back to Parent Portal <ArrowRight size={16} />
            </button>
          )}

          <p className="text-center text-[11px] font-semibold text-text-muted">
            Powered by <span className="text-gradient font-extrabold">PassMate</span> · Secure Hostel Gate Pass System
          </p>
        </div>
      </div>
    </ParentPortalBackdrop>
  );
};

export default ParentApprovalPage;
