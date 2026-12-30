import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, Loader, QrCode, AlertTriangle, Clock, Copy, Check, Mail,
  MessageCircle, Share2, Link2, RefreshCw, CheckCircle2, XCircle,
  Ticket, Sparkles, ShieldCheck, CalendarDays, MapPin,
} from 'lucide-react';
import { getPass, type GatePass } from '../../services/passService';
import { passApi } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import QRDisplay from '../../components/ui/QRDisplay';
import { format } from 'date-fns';
import { reasonLabel, buildApprovalMessage, buildMailtoUrl, buildWhatsAppUrl } from '../../utils/passUtils';
import toast from 'react-hot-toast';

const PassViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [pass,      setPass]      = useState<GatePass | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound,  setNotFound]  = useState(false);

  const [approvalUrl, setApprovalUrl] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError,   setLinkError]   = useState<string | null>(null);
  const [copied,      setCopied]      = useState(false);

  useEffect(() => {
    if (!id) { setNotFound(true); setIsLoading(false); return; }

    getPass(id)
      .then(data => {
        if (!data) setNotFound(true);
        else setPass(data);
      })
      .catch(err => {
        console.error('[PassViewPage] Failed to load pass:', err);
        setNotFound(true);
      })
      .finally(() => setIsLoading(false));
  }, [id]);

  const loadApprovalLink = useCallback(async (passId: string) => {
    setLinkLoading(true);
    setLinkError(null);
    try {
      const res = await passApi.createParentToken(passId);
      if (res.parentApprovalUrl) {
        setApprovalUrl(res.parentApprovalUrl);
      } else {
        setApprovalUrl(`${window.location.origin}/parent/approve/${passId}`);
      }
    } catch (err: any) {
      setLinkError(err?.message || 'Could not generate the approval link.');
    } finally {
      setLinkLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!pass) return;
    const awaitingParent = pass.status === 'pending' && (pass.parentApproved === null || pass.parentApproved === undefined);
    if (awaitingParent && !approvalUrl && !linkLoading && !linkError) {
      loadApprovalLink(pass.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pass?.id, pass?.status, pass?.parentApproved]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <Ticket size={26} className="text-white" />
        </div>
        <Loader className="animate-spin text-brand-600" size={22} />
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-text-muted">Loading your pass…</p>
      </div>
    );
  }

  if (notFound || !pass) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center p-6 gap-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(244,63,94,0.8)]">
          <AlertTriangle size={30} />
        </div>
        <h2 className="text-2xl font-extrabold font-sora text-text-primary tracking-tight">Pass Not Found</h2>
        <p className="text-text-secondary text-sm max-w-xs">This pass may have been deleted or the link is invalid.</p>
        <button onClick={() => navigate(-1)} className="btn btn-secondary mt-2 h-11 px-5">
          <ChevronLeft size={16} /> Go Back
        </button>
      </div>
    );
  }

  const isApproved = pass.status === 'approved' || pass.status === 'active';
  const isReturned = pass.status === 'returned';
  const isExpired  = new Date() > pass.expectedReturn;
  const awaitingParent = pass.status === 'pending' && (pass.parentApproved === null || pass.parentApproved === undefined);
  const parentRejected = pass.status === 'parent_rejected' || pass.parentApproved === false;
  const wardenRejected = pass.status === 'rejected';

  const headerStatus = isReturned
    ? { label: 'Returned', cls: 'bg-teal-400/20 border-teal-300/30 text-teal-100', dot: 'bg-teal-300' }
    : isApproved && !isExpired
    ? { label: '✓ Valid Pass', cls: 'bg-emerald-400/20 border-emerald-300/30 text-emerald-100', dot: 'bg-emerald-300' }
    : pass.status === 'parent_approved'
    ? { label: 'Awaiting Warden', cls: 'bg-sky-400/20 border-sky-300/30 text-sky-100', dot: 'bg-sky-300' }
    : parentRejected || wardenRejected
    ? { label: parentRejected ? 'Parent Declined' : 'Rejected', cls: 'bg-rose-400/20 border-rose-300/30 text-rose-100', dot: 'bg-rose-300' }
    : isExpired || pass.status === 'expired'
    ? { label: 'Expired', cls: 'bg-slate-400/20 border-slate-300/30 text-slate-100', dot: 'bg-slate-300' }
    : { label: 'Pending', cls: 'bg-amber-400/20 border-amber-300/30 text-amber-100', dot: 'bg-amber-300' };

  const shareCtx = {
    passId: pass.id,
    url: approvalUrl ?? '',
    studentName: pass.studentName,
    reason: pass.reason,
    reasonDetail: pass.reasonDetail,
    outTime: pass.outTime,
    expectedReturn: pass.expectedReturn,
  };
  const parentEmail = (user as any)?.parentEmail as string | undefined;
  const parentPhone = (user as any)?.parentPhone as string | undefined;
  const message = approvalUrl
    ? buildApprovalMessage(shareCtx)
    : buildApprovalMessage({ ...shareCtx, url: `${window.location.origin}/parent/approve/${pass.id}` });

  const copyLink = async () => {
    if (!approvalUrl) return;
    try {
      await navigator.clipboard.writeText(approvalUrl);
      setCopied(true);
      toast.success('Approval link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy — select and copy the link manually.');
    }
  };

  const showShareForParent = awaitingParent || pass.status === 'parent_approved';

  const tone = isReturned
    ? { orb: 'from-emerald-400 via-teal-500 to-cyan-500', glow: 'bg-emerald-400/40', title: 'Pass Completed', icon: <CheckCircle2 size={34} /> }
    : awaitingParent || pass.status === 'parent_approved'
    ? { orb: 'from-amber-400 via-orange-500 to-rose-500', glow: 'bg-amber-400/40', title: pass.status === 'parent_approved' ? 'Waiting for Warden Approval' : 'Waiting for Parent Approval', icon: <Clock size={34} /> }
    : parentRejected
    ? { orb: 'from-rose-400 via-pink-500 to-red-500', glow: 'bg-rose-400/40', title: 'Parent Declined the Request', icon: <XCircle size={34} /> }
    : { orb: 'from-rose-400 via-pink-500 to-red-500', glow: 'bg-rose-400/40', title: isExpired ? 'Pass Expired' : 'Request Rejected by Warden', icon: <AlertTriangle size={34} /> };

  return (
    <div className="min-h-screen bg-bg-base flex flex-col page-enter">

      {/* ── Aurora hero header ── */}
      <div className="relative overflow-hidden bg-gradient-ink text-white px-5 sm:px-8 pt-7 pb-24 flex-shrink-0">
        <div className={`pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full blur-[80px] ${isApproved && !isExpired ? 'bg-indigo-500/50' : isReturned ? 'bg-teal-500/40' : 'bg-fuchsia-500/40'}`} />
        <div className="pointer-events-none absolute -bottom-28 right-0 h-72 w-72 rounded-full bg-fuchsia-500/35 blur-[80px]" />
        <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" />

        <div className="relative max-w-2xl mx-auto">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur px-3.5 py-1.5 text-[12px] font-bold text-white/85 hover:text-white transition-all"
          >
            <ChevronLeft size={15} /> Back to Dashboard
          </button>

          <div className="flex items-center gap-3.5 mt-6">
            <div className="w-[52px] h-[52px] rounded-2xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center shadow-lg flex-shrink-0">
              <QrCode size={24} />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold font-sora tracking-[-0.03em] leading-none">Gate Pass</h1>
              <p className="text-indigo-200/70 text-[11.5px] font-mono mt-1.5">#{pass.id.slice(0, 12).toUpperCase()}</p>
            </div>
            <span className={`ml-auto inline-flex items-center gap-1.5 border text-[10.5px] px-3 py-1.5 rounded-full font-extrabold uppercase tracking-[0.1em] backdrop-blur-md flex-shrink-0 ${headerStatus.cls}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${headerStatus.dot}`} />
              {headerStatus.label}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-200/60">Reason</p>
              <p className="font-extrabold font-sora text-lg tracking-tight mt-0.5">{reasonLabel(pass.reason)}</p>
            </div>
            {pass.reasonDetail && (
              <p className="text-[12.5px] text-indigo-100/70 pb-1 max-w-xs truncate">{pass.reasonDetail}</p>
            )}
            <div className="ml-auto flex items-center gap-2 text-[11.5px] font-bold text-indigo-100/80 pb-1">
              <CalendarDays size={13} /> {format(pass.outTime, 'MMM d')} · {format(pass.outTime, 'h:mm a')}
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 px-4 sm:px-6 pb-12 -mt-14 relative">
        <div className="max-w-2xl mx-auto space-y-5">

          {/* QR Code — approved/active within validity */}
          {isApproved && !isExpired ? (
            <div className="relative overflow-hidden rounded-[30px] bg-white/90 backdrop-blur-xl border border-border/80 shadow-[0_30px_70px_-32px_rgba(76,29,149,0.5)] p-6 sm:p-8">
              <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full bg-emerald-400/20 blur-[70px]" />
              <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-emerald-700 w-fit">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  Live QR · Scan at security gate
                </div>
                <span className="text-[11px] font-semibold text-text-muted inline-flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-emerald-500" /> {pass.status === 'active' ? 'Currently out of campus' : 'Ready to exit'}
                </span>
              </div>
              <div className="relative flex justify-center">
                <QRDisplay
                  value={pass.qrData ?? `passmate:${pass.id}`}
                  passId={pass.id.slice(0, 12)}
                  studentName={pass.studentName ?? 'Student'}
                  usn={pass.usn ?? ''}
                  validUntil={format(pass.expectedReturn, 'MMM d, yyyy – h:mm a')}
                  size={220}
                  showActions={false}
                />
              </div>
            </div>
          ) : (
            /* Non-QR state card */
            <div className="relative overflow-hidden rounded-[30px] bg-white/90 backdrop-blur-xl border border-border/80 shadow-[0_30px_70px_-32px_rgba(76,29,149,0.4)] p-6 sm:p-8 text-center">
              <div className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full blur-[70px] ${tone.glow}`} />
              <div className="relative">
                <div className={`relative w-[76px] h-[76px] mx-auto mb-5`}>
                  <div className={`absolute inset-0 rounded-[24px] blur-lg opacity-60 ${tone.glow}`} />
                  <div className={`relative w-full h-full rounded-[24px] bg-gradient-to-br ${tone.orb} text-white flex items-center justify-center shadow-[0_18px_36px_-14px_rgba(20,17,43,0.35)] ring-1 ring-white/40`}>
                    {tone.icon}
                  </div>
                </div>
                <h3 className="font-extrabold text-[22px] font-sora tracking-tight text-text-primary">
                  {isReturned ? 'Pass Completed' :
                   awaitingParent ? 'Waiting for Parent Approval' :
                   pass.status === 'parent_approved' ? 'Waiting for Warden Approval' :
                   pass.status === 'parent_rejected' ? 'Parent Declined the Request' :
                   pass.status === 'rejected' ? 'Request Rejected by Warden' :
                   'Pass Expired'}
                </h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto leading-relaxed">
                  {isReturned && 'You have successfully returned to campus. This pass is now closed.'}
                  {!isReturned && awaitingParent && 'Share the secure approval link below with your parent. Once they approve, the warden will review your request.'}
                  {!isReturned && pass.status === 'parent_approved' && 'Your parent approved this request. It is now waiting for warden approval.'}
                  {!isReturned && pass.status === 'parent_rejected' && 'Your parent declined this pass request. Submit a new request after discussing with them.'}
                  {!isReturned && pass.status === 'rejected' && (pass.wardenNote ? `Warden note: “${pass.wardenNote}”` : 'Your request was not approved by the warden.')}
                  {!isReturned && pass.status === 'expired' && 'This pass expired before it was used. Submit a new request if you still need to go out.'}
                  {!isReturned && isApproved && isExpired && 'This pass is past its expected return time and can no longer be used to exit.'}
                </p>
                {!isReturned && (pass.status === 'parent_rejected' || pass.status === 'rejected' || pass.status === 'expired' || (isApproved && isExpired)) && (
                  <button onClick={() => navigate('/student/request/new')} className="btn btn-primary mt-5 h-11 px-6 text-sm">
                    Submit New Request
                  </button>
                )}

                {/* Journey timeline for pending/approved */}
                {(awaitingParent || pass.status === 'parent_approved' || isReturned) && (
                  <div className="mt-7 flex items-center justify-center gap-2 sm:gap-3">
                    {[
                      { label: 'Submitted', done: true },
                      { label: 'Parent', done: pass.parentApproved === true || isReturned },
                      { label: 'Warden', done: pass.status === 'approved' || pass.status === 'active' || isReturned },
                      { label: 'Gate', done: isReturned || pass.status === 'active' },
                    ].map((s, i, arr) => (
                      <React.Fragment key={s.label}>
                        <div className="flex flex-col items-center gap-1.5">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                            s.done ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm' : 'bg-bg-muted text-text-muted border border-border'
                          }`}>
                            {s.done ? <Check size={13} strokeWidth={3} /> : i + 1}
                          </span>
                          <span className={`text-[10px] font-bold uppercase tracking-[0.08em] ${s.done ? 'text-emerald-600' : 'text-text-muted'}`}>{s.label}</span>
                        </div>
                        {i < arr.length - 1 && <div className={`w-7 sm:w-10 h-[2px] rounded-full mb-4 ${s.done ? 'bg-emerald-300' : 'bg-border'}`} />}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Parent approval link sharing */}
          {showShareForParent && !isReturned && (
            <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_16px_40px_-24px_rgba(76,29,149,0.35)] p-5 sm:p-6">
              <h3 className="font-extrabold font-sora text-text-primary flex items-center gap-2.5 mb-4 tracking-tight">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white flex items-center justify-center shadow-[0_10px_20px_-10px_rgba(99,102,241,0.8)]">
                  <Link2 size={16} />
                </span>
                {awaitingParent ? 'Share Parent Approval Link' : 'Parent Approval Link'}
                <span className="ml-auto inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-emerald-600 bg-emerald-50 border border-emerald-200/80 rounded-full px-2 py-0.5">
                  <Sparkles size={10} /> No login needed
                </span>
              </h3>

              {awaitingParent ? (
                <>
                  {linkLoading && (
                    <div className="flex items-center gap-2.5 text-sm text-text-secondary bg-bg-muted/70 border border-border rounded-xl px-4 py-3">
                      <RefreshCw size={15} className="animate-spin text-brand-600" /> Generating secure approval link…
                    </div>
                  )}
                  {linkError && !linkLoading && (
                    <div className="bg-rose-50 border border-rose-200/80 rounded-2xl p-3.5 text-sm text-rose-700">
                      <p className="flex items-start gap-2 font-semibold"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />{linkError}</p>
                      <button
                        onClick={() => { setLinkError(null); loadApprovalLink(pass.id); }}
                        className="btn btn-secondary h-9 px-3.5 text-xs mt-2.5"
                      >
                        <RefreshCw size={13} /> Retry
                      </button>
                    </div>
                  )}
                  {approvalUrl && !linkLoading && (
                    <>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={approvalUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label="Parent approval link"
                          className="flex-1 min-w-0 text-xs font-mono bg-bg-muted/70 border border-border rounded-xl px-3.5 py-2.5 text-text-secondary focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
                        />
                        <button onClick={copyLink} className="btn btn-secondary px-4 h-10 text-sm">
                          {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                        <a
                          href={parentEmail ? buildMailtoUrl(parentEmail, shareCtx) : `mailto:?subject=${encodeURIComponent(`Gate pass approval needed for ${pass.studentName ?? 'your ward'}`)}&body=${encodeURIComponent(message)}`}
                          className="btn btn-secondary h-10 text-[13px]"
                        >
                          <Mail size={15} /> Email
                        </a>
                        {parentPhone ? (
                          <a
                            href={buildWhatsAppUrl(parentPhone, shareCtx)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary h-10 text-[13px]"
                          >
                            <MessageCircle size={15} /> WhatsApp
                          </a>
                        ) : (
                          <button
                            onClick={() => { navigator.clipboard.writeText(message).then(() => toast.success('Message copied')).catch(() => {}); }}
                            className="btn btn-secondary h-10 text-[13px]"
                          >
                            <MessageCircle size={15} /> Copy Message
                          </button>
                        )}
                        {parentPhone ? (
                          <a
                            href={`sms:+91${parentPhone.replace(/\D/g, '').slice(-10)}?body=${encodeURIComponent(message)}`}
                            className="btn btn-secondary h-10 text-[13px]"
                          >
                            <MessageCircle size={15} /> SMS
                          </a>
                        ) : (
                          <button onClick={copyLink} className="btn btn-secondary h-10 text-[13px]">
                            <Copy size={15} /> Copy Link
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            if (navigator.share) {
                              try { await navigator.share({ title: 'PassMate — Parent Approval', text: message, url: approvalUrl }); } catch { /* dismissed */ }
                            } else copyLink();
                          }}
                          className="btn btn-primary h-10 text-[13px]"
                        >
                          <Share2 size={15} /> Share
                        </button>
                      </div>
                      <p className="text-xs text-text-muted mt-3 leading-relaxed">
                        This link is single-use and lets your parent approve or decline without logging in.
                        {parentEmail ? <> Registered parent email: <span className="font-semibold text-text-secondary">{parentEmail}</span>.</> : null}
                      </p>
                    </>
                  )}
                </>
              ) : (
                <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-xl px-4 py-3 flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={16} /> Parent approved on {pass.parentApprovedAt ? format(pass.parentApprovedAt, 'MMM d, h:mm a') : 'record'}.
                </p>
              )}
            </div>
          )}

          {/* Parent note */}
          {pass.parentNote && (
            <div className={`rounded-[22px] px-5 py-4 border ${parentRejected ? 'bg-rose-50/90 border-rose-200/80' : 'bg-sky-50/90 border-sky-200/80'}`}>
              <p className={`text-[10px] font-extrabold uppercase tracking-[0.14em] mb-1.5 ${parentRejected ? 'text-rose-700' : 'text-sky-700'}`}>Parent Note</p>
              <p className={`text-sm italic ${parentRejected ? 'text-rose-800' : 'text-sky-800'}`}>“{pass.parentNote}”</p>
            </div>
          )}

          {/* Pass Details Card */}
          <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_16px_40px_-26px_rgba(76,29,149,0.35)]">
            <div className="relative px-5 py-4 border-b border-border/70 flex items-center gap-2.5">
              <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-ink-700 to-brand-700 text-white flex items-center justify-center shadow-sm">
                <Ticket size={15} />
              </span>
              <p className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-text-secondary">Pass Details</p>
              <span className="ml-auto font-mono text-[10px] text-text-muted">{pass.id.slice(0, 8)}</span>
            </div>
            <div className="divide-y divide-border/60">
              {[
                { label: 'Student Name',    value: pass.studentName ?? '—' },
                { label: 'USN',             value: pass.usn ?? '—',           mono: true },
                { label: 'Room',            value: pass.room ?? '—' },
                { label: 'Hostel Block',    value: pass.hostel ?? '—' },
                { label: 'Reason',          value: reasonLabel(pass.reason) },
                { label: 'Details',         value: pass.reasonDetail ?? '—' },
                { label: 'Out Time',        value: format(pass.outTime, 'EEE, MMM d · h:mm a') },
                { label: 'Return By',       value: format(pass.expectedReturn, 'EEE, MMM d · h:mm a') },
                pass.exitTime  ? { label: 'Exited at',  value: format(pass.exitTime, 'EEE, MMM d · h:mm a') } : null,
                pass.entryTime ? { label: 'Returned at', value: format(pass.entryTime, 'EEE, MMM d · h:mm a') } : null,
                pass.isLate    ? { label: 'Late Return', value: '⚠️ Yes — returned after expected time', warn: true } : null,
              ].filter(Boolean).map((row: any) => (
                <div key={row.label} className="flex justify-between px-5 py-3.5 text-sm gap-4">
                  <span className="text-text-muted font-semibold flex-shrink-0 text-[12.5px]">{row.label}</span>
                  <span className={`text-right font-bold text-[13px] ${row.mono ? 'font-mono' : ''} ${row.warn ? 'text-rose-600' : 'text-text-primary'}`}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Warden note */}
          {pass.wardenNote && (
            <div className="rounded-[22px] bg-amber-50/90 border border-amber-200/80 px-5 py-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-amber-700 mb-1.5">Warden Note</p>
              <p className="text-sm text-amber-900 italic">“{pass.wardenNote}”</p>
            </div>
          )}

          <p className="text-center text-[11px] font-semibold text-text-muted flex items-center justify-center gap-1.5 pt-2">
            <MapPin size={11} /> Show this pass at the security gate · PassMate verified
          </p>
        </div>
      </div>
    </div>
  );
};

export default PassViewPage;
