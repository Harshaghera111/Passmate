import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { CheckCircle2, XCircle, Clock, ShieldCheck, Loader, AlertCircle, LogOut, Mail } from 'lucide-react';
import type { GatePass } from '../../services/passService';
import { passApi } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import toast from 'react-hot-toast';

const REASON_LABELS: Record<string, string> = {
  home_visit: 'Home Visit',
  medical: 'Medical',
  personal: 'Personal Work',
  event: 'College Event',
  other: 'Other',
};

const ParentApprovalPage: React.FC = () => {
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const passId = paramId || searchParams.get('id') || '';
  const token = searchParams.get('token') || '';

  const { isAuthenticated, logout } = useAuthStore();
  const [pass, setPass]         = useState<GatePass | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionDone, setActionDone] = useState(false);
  const [decision, setDecision] = useState<'approved' | 'rejected' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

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
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center gap-3">
        <Loader className="animate-spin text-accent-primary" size={40} />
        <p className="text-sm text-text-muted font-medium">Verifying approval link…</p>
      </div>
    );
  }

  // ── Parent portal landing (no passId in URL) ──────────────────────────────
  if (!passId) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl shadow-blue-900/10 border border-border overflow-hidden text-center">
          <div className="bg-gradient-hero p-8 text-white relative overflow-hidden">
            <div className="absolute inset-0 bg-white/5 rounded-full blur-3xl scale-150" />
            <div className="relative z-10">
              <ShieldCheck size={48} className="mx-auto mb-3 drop-shadow-md text-emerald-300" />
              <h1 className="text-2xl font-black font-sora">Parent Portal</h1>
              <p className="text-blue-100 text-sm mt-1">PassMate Gate Pass Approvals</p>
            </div>
          </div>
          <div className="p-8 space-y-5">
            <div className="w-16 h-16 bg-blue-50 text-accent-primary rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
              <Clock size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold font-sora text-text-primary">No Active Pass Request Open</h2>
              <p className="text-text-muted text-sm mt-2 leading-relaxed">
                When your ward requests a gate pass, open the approval link they share with you (sent to your registered email) to review and respond.
              </p>
            </div>
            <div className="p-4 bg-bg-muted rounded-2xl border border-border text-xs text-text-secondary text-left space-y-1.5">
              <p className="font-semibold text-text-primary">How approvals work:</p>
              <p>1. Student creates an out-pass request.</p>
              <p>2. You receive a unique approval link from your ward.</p>
              <p>3. Open the link to review and approve or decline — no login needed.</p>
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-secondary w-full h-11 text-sm flex items-center justify-center gap-2 hover:bg-gray-100 transition-colors"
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
      </div>
    );
  }

  // ── Invalid / expired link state ──────────────────────────────────────────
  if (!pass) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center p-6 text-center">
        <AlertCircle size={64} className="text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-text-primary">Approval Link Not Valid</h1>
        <p className="text-text-muted mt-2 max-w-sm text-sm">
          {loadError || 'The approval link may be invalid or expired.'}
        </p>
        <p className="text-text-muted mt-3 max-w-sm text-xs">
          Ask your ward to open the pass in PassMate and share a fresh approval link with you.
        </p>
      </div>
    );
  }

  const now = new Date();
  const isExpired = now > pass.expectedReturn;
  const isAlreadyResponded = pass.parentApproved !== null && pass.parentApproved !== undefined;
  const isAwaitingParent = pass.status === 'pending' && !isAlreadyResponded && !isExpired;
  const reasonLabel = REASON_LABELS[pass.reason] ?? pass.reason;

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl shadow-blue-900/10 border border-border overflow-hidden">

        {/* Header */}
        <div className="bg-gradient-hero p-8 text-white text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-white/5 rounded-full blur-3xl scale-150" />
          <div className="relative z-10">
            <ShieldCheck size={48} className="mx-auto mb-3 drop-shadow-md" />
            <h1 className="text-2xl font-black font-sora">Parent Approval</h1>
            <p className="text-blue-100 text-sm mt-1">PassMate Gate Pass Request</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Student Info */}
          <div className="flex items-center gap-4 bg-bg-muted p-4 rounded-2xl border border-border">
            <div className="w-14 h-14 bg-gradient-hero text-white rounded-full flex items-center justify-center font-black text-2xl shadow-inner shadow-black/20">
              {pass.studentName?.[0] ?? 'S'}
            </div>
            <div>
              <p className="font-bold text-text-primary text-lg">{pass.studentName}</p>
              <p className="text-text-muted text-xs font-mono">{pass.usn} · Room {pass.room}</p>
              {pass.hostel && <p className="text-text-muted text-xs mt-0.5">{pass.hostel}</p>}
            </div>
          </div>

          {/* Pass Details */}
          <div className="bg-bg-muted rounded-2xl border border-border p-4 space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <Clock size={16} className="text-text-muted flex-shrink-0" />
              <div>
                <p className="text-xs text-text-muted">Out Time</p>
                <p className="font-semibold text-text-primary">{format(pass.outTime, 'MMM d, h:mm a')}</p>
              </div>
            </div>
            <div className="border-t border-border" />
            <div className="flex items-center gap-3">
              <Clock size={16} className="text-amber-500 flex-shrink-0" />
              <div>
                <p className="text-xs text-text-muted">Expected Return</p>
                <p className="font-semibold text-text-primary">{format(pass.expectedReturn, 'MMM d, h:mm a')}</p>
              </div>
            </div>
            <div className="border-t border-border" />
            <div>
              <p className="text-xs text-text-muted mb-1">Reason · {reasonLabel}</p>
              <p className="font-semibold text-text-primary">{pass.reasonDetail}</p>
            </div>
          </div>

          {/* Action / Result */}
          {actionDone ? (
            <div className={`rounded-2xl p-6 text-center border-2 ${decision === 'approved' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
              {decision === 'approved'
                ? <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
                : <XCircle size={48} className="text-red-500 mx-auto mb-3" />}
              <h2 className="text-xl font-black font-sora text-text-primary mb-1">
                {decision === 'approved' ? 'Pass Approved!' : 'Pass Rejected'}
              </h2>
              <p className="text-sm text-text-muted">
                {decision === 'approved'
                  ? "The warden will receive this decision. Your ward's safety is our priority."
                  : 'The hostel has been notified of your rejection.'}
              </p>
            </div>
          ) : isAlreadyResponded ? (
            <div className={`rounded-2xl p-5 text-center border-2 ${pass.parentApproved ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
              {pass.parentApproved
                ? <CheckCircle2 size={32} className="text-emerald-500 mx-auto mb-2" />
                : <XCircle size={32} className="text-red-500 mx-auto mb-2" />}
              <p className="font-semibold text-text-primary">
                You have already {pass.parentApproved ? 'approved' : 'rejected'} this pass.
              </p>
            </div>
          ) : isExpired ? (
            <div className="rounded-2xl p-5 text-center border-2 bg-gray-50 border-gray-200">
              <Clock size={32} className="text-gray-400 mx-auto mb-2" />
              <p className="font-semibold text-text-primary">This request has expired.</p>
              <p className="text-sm text-text-muted mt-1">No action is needed. Ask your ward to submit a new request.</p>
            </div>
          ) : !isAwaitingParent ? (
            <div className="rounded-2xl p-5 text-center border-2 bg-gray-50 border-gray-200">
              <AlertCircle size={32} className="text-gray-400 mx-auto mb-2" />
              <p className="font-semibold text-text-primary">This request is no longer awaiting parent approval.</p>
              <p className="text-sm text-text-muted mt-1 capitalize">Current status: {pass.status.replace('_', ' ')}</p>
            </div>
          ) : (
            <div className="flex gap-3">
              <button
                onClick={() => handleDecision(false)}
                disabled={actionLoading}
                className="flex-1 py-4 rounded-2xl bg-red-50 text-red-600 font-black text-lg border-2 border-red-200 hover:bg-red-100 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {actionLoading ? <Loader className="animate-spin" size={20} /> : <XCircle size={20} />}
                Reject
              </button>
              <button
                onClick={() => handleDecision(true)}
                disabled={actionLoading}
                className="flex-1 py-4 rounded-2xl bg-emerald-500 text-white font-black text-lg border-2 border-emerald-500 hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/25 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {actionLoading ? <Loader className="animate-spin" size={20} /> : <CheckCircle2 size={20} />}
                Approve
              </button>
            </div>
          )}

          {pass.parentApproved === false && pass.status === 'parent_rejected' && (
            <p className="text-center text-xs text-text-muted flex items-center justify-center gap-1.5">
              <Mail size={12} /> The student and warden have been notified of your decision.
            </p>
          )}

          <p className="text-center text-xs text-text-muted">
            Powered by <span className="font-semibold text-accent-primary">PassMate</span> · Secure Hostel Gate Pass System
          </p>
        </div>
      </div>
    </div>
  );
};

export default ParentApprovalPage;
