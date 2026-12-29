import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, Loader, QrCode, AlertTriangle, Clock, Copy, Check, Mail,
  MessageCircle, Share2, Link2, RefreshCw, CheckCircle2, XCircle,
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

  // Auto-generate the parent approval link for passes still awaiting the parent.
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
      <div className="min-h-screen bg-bg-base flex items-center justify-center">
        <Loader className="animate-spin text-accent-primary" size={36} />
      </div>
    );
  }

  if (notFound || !pass) {
    return (
      <div className="min-h-screen bg-bg-base flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
          <AlertTriangle size={32} className="text-red-500" />
        </div>
        <h2 className="text-xl font-bold font-sora text-text-primary">Pass Not Found</h2>
        <p className="text-text-muted text-sm">This pass may have been deleted or the link is invalid.</p>
        <button onClick={() => navigate(-1)} className="btn btn-secondary mt-2">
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
    ? { label: '✓ Returned', cls: 'bg-white/20 border-white/30 text-white' }
    : isApproved && !isExpired
    ? { label: '✓ Valid', cls: 'bg-white/20 border-white/30 text-white' }
    : pass.status === 'parent_approved'
    ? { label: 'Awaiting Warden', cls: 'bg-blue-500/30 border-blue-300/30 text-blue-50' }
    : parentRejected
    ? { label: 'Parent Declined', cls: 'bg-red-500/30 border-red-300/30 text-red-100' }
    : wardenRejected
    ? { label: 'Rejected', cls: 'bg-red-500/30 border-red-300/30 text-red-100' }
    : isExpired || pass.status === 'expired'
    ? { label: 'Expired', cls: 'bg-red-500/30 border-red-300/30 text-red-100' }
    : { label: 'Pending', cls: 'bg-amber-500/30 border-amber-300/30 text-amber-100' };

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

  return (
    <div className="min-h-screen bg-bg-base flex flex-col page-enter">

      {/* Header */}
      <div className={`text-white p-6 pt-10 pb-8 flex-shrink-0 ${isApproved && !isExpired ? 'bg-gradient-to-br from-accent-primary to-blue-600' : isReturned ? 'bg-gradient-to-br from-emerald-600 to-emerald-800' : 'bg-gradient-to-br from-gray-600 to-gray-800'}`}>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1 text-white/80 hover:text-white text-sm font-medium mb-6 transition-colors"
        >
          <ChevronLeft size={18} /> Back to Dashboard
        </button>

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm border border-white/20">
            <QrCode size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold font-sora">Gate Pass</h1>
            <p className="text-blue-100 text-xs font-mono">#{pass.id.slice(0, 12)}</p>
          </div>

          <div className="ml-auto">
            <span className={`border text-xs px-3 py-1.5 rounded-badge font-bold uppercase tracking-wider backdrop-blur-sm ${headerStatus.cls}`}>
              {headerStatus.label}
            </span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6 max-w-2xl w-full mx-auto">

        {/* QR Code — only for approved/active passes within validity */}
        {isApproved && !isExpired ? (
          <div className="flex justify-center">
            <QRDisplay
              value={pass.qrData ?? `passmate:${pass.id}`}
              passId={pass.id.slice(0, 12)}
              studentName={pass.studentName ?? 'Student'}
              usn={pass.usn ?? ''}
              validUntil={format(pass.expectedReturn, 'MMM d, yyyy – h:mm a')}
              size={220}
            />
          </div>
        ) : (
          /* Non-QR state card */
          <div className={`rounded-2xl p-6 border text-center ${
            isReturned
              ? 'bg-emerald-50 border-emerald-200'
              : awaitingParent || pass.status === 'parent_approved'
              ? 'bg-amber-50 border-amber-200'
              : 'bg-red-50 border-red-200'
          }`}>
            <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center mx-auto mb-3 shadow-sm">
              {isReturned ? (
                <CheckCircle2 size={30} className="text-emerald-500" />
              ) : awaitingParent || pass.status === 'parent_approved' ? (
                <Clock size={28} className="text-amber-500" />
              ) : parentRejected ? (
                <XCircle size={30} className="text-red-500" />
              ) : (
                <AlertTriangle size={28} className="text-red-500" />
              )}
            </div>
            <h3 className="font-bold text-lg font-sora text-text-primary">
              {isReturned && 'Pass Completed'}
              {!isReturned && awaitingParent && 'Waiting for Parent Approval'}
              {!isReturned && pass.status === 'parent_approved' && 'Waiting for Warden Approval'}
              {!isReturned && pass.status === 'parent_rejected' && 'Parent Declined the Request'}
              {!isReturned && pass.status === 'rejected' && 'Request Rejected by Warden'}
              {!isReturned && pass.status === 'expired' && 'Pass Expired'}
              {!isReturned && isApproved && isExpired && 'Pass Expired'}
            </h3>
            <p className="text-sm text-text-muted mt-1 max-w-md mx-auto">
              {isReturned && 'You have successfully returned to campus. This pass is now closed.'}
              {!isReturned && awaitingParent && 'Share the secure approval link below with your parent. Once they approve, the warden will review your request.'}
              {!isReturned && pass.status === 'parent_approved' && 'Your parent approved this request. It is now waiting for warden approval.'}
              {!isReturned && pass.status === 'parent_rejected' && 'Your parent declined this pass request. Submit a new request after discussing with them.'}
              {!isReturned && pass.status === 'rejected' && (pass.wardenNote ? `Warden note: "${pass.wardenNote}"` : 'Your request was not approved by the warden.')}
              {!isReturned && pass.status === 'expired' && 'This pass expired before it was used. Submit a new request if you still need to go out.'}
              {!isReturned && isApproved && isExpired && 'This pass is past its expected return time and can no longer be used to exit.'}
            </p>
            {!isReturned && (pass.status === 'parent_rejected' || pass.status === 'rejected') && (
              <button
                onClick={() => navigate('/student/request/new')}
                className="btn btn-primary mt-4 h-10 px-5 text-sm"
              >
                Submit New Request
              </button>
            )}
          </div>
        )}

        {/* Parent approval link sharing (pending / awaiting parent) */}
        {showShareForParent && !isReturned && (
          <div className="bg-white rounded-2xl border border-border shadow-sm p-5">
            <h3 className="font-semibold font-sora text-text-primary flex items-center gap-2 mb-3">
              <Link2 size={16} className="text-accent-primary" />
              {awaitingParent ? 'Share Parent Approval Link' : 'Parent Approval Link'}
            </h3>

            {awaitingParent ? (
              <>
                {linkLoading && (
                  <div className="flex items-center gap-2 text-sm text-text-muted bg-bg-muted border border-border rounded-xl px-4 py-3">
                    <RefreshCw size={15} className="animate-spin" /> Generating secure approval link…
                  </div>
                )}
                {linkError && !linkLoading && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                    <p className="flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />{linkError}</p>
                    <button
                      onClick={() => { setLinkError(null); loadApprovalLink(pass.id); }}
                      className="btn btn-secondary h-9 px-3 text-xs gap-1.5 mt-2"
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
                        className="flex-1 min-w-0 text-xs font-mono bg-bg-muted border border-border rounded-input px-3 py-2.5 text-text-secondary"
                      />
                      <button onClick={copyLink} className="btn btn-secondary px-3 h-10 text-sm gap-1.5">
                        {copied ? <Check size={15} /> : <Copy size={15} />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                      <a
                        href={parentEmail ? buildMailtoUrl(parentEmail, shareCtx) : `mailto:?subject=${encodeURIComponent(`Gate pass approval needed for ${pass.studentName ?? 'your ward'}`)}&body=${encodeURIComponent(message)}`}
                        className="btn btn-secondary h-10 text-sm gap-1.5"
                      >
                        <Mail size={15} /> Email
                      </a>
                      {parentPhone ? (
                        <a
                          href={buildWhatsAppUrl(parentPhone, shareCtx)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary h-10 text-sm gap-1.5"
                        >
                          <MessageCircle size={15} /> WhatsApp
                        </a>
                      ) : (
                        <button
                          onClick={() => { navigator.clipboard.writeText(message).then(() => toast.success('Message copied')).catch(() => {}); }}
                          className="btn btn-secondary h-10 text-sm gap-1.5"
                        >
                          <MessageCircle size={15} /> Copy Message
                        </button>
                      )}
                      {parentPhone ? (
                        <a
                          href={`sms:+91${parentPhone.replace(/\D/g, '').slice(-10)}?body=${encodeURIComponent(message)}`}
                          className="btn btn-secondary h-10 text-sm gap-1.5"
                        >
                          <MessageCircle size={15} /> SMS
                        </a>
                      ) : (
                        <button onClick={copyLink} className="btn btn-secondary h-10 text-sm gap-1.5">
                          <Copy size={15} /> Copy Link
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          if (navigator.share) {
                            try { await navigator.share({ title: 'PassMate — Parent Approval', text: message, url: approvalUrl }); } catch { /* dismissed */ }
                          } else copyLink();
                        }}
                        className="btn btn-primary h-10 text-sm gap-1.5"
                      >
                        <Share2 size={15} /> Share
                      </button>
                    </div>
                    <p className="text-xs text-text-muted mt-3">
                      This link is single-use and lets your parent approve or decline without logging in.
                      {parentEmail ? <> Registered parent email: <span className="font-medium text-text-secondary">{parentEmail}</span>.</> : null}
                    </p>
                  </>
                )}
              </>
            ) : (
              <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center gap-2">
                <CheckCircle2 size={16} /> Parent approved on {pass.parentApprovedAt ? format(pass.parentApprovedAt, 'MMM d, h:mm a') : 'record'}.
              </p>
            )}
          </div>
        )}

        {/* Parent note */}
        {pass.parentNote && (
          <div className={`border rounded-xl px-5 py-4 ${parentRejected ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-200'}`}>
            <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${parentRejected ? 'text-red-700' : 'text-blue-700'}`}>Parent Note</p>
            <p className={`text-sm italic ${parentRejected ? 'text-red-800' : 'text-blue-800'}`}>"{pass.parentNote}"</p>
          </div>
        )}

        {/* Pass Details Card */}
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-bg-muted border-b border-border">
            <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Pass Details</p>
          </div>
          <div className="divide-y divide-border">
            {[
              { label: 'Student Name',    value: pass.studentName ?? '—'                                      },
              { label: 'USN',             value: pass.usn ?? '—',           mono: true                         },
              { label: 'Room',            value: pass.room ?? '—'                                              },
              { label: 'Hostel Block',    value: pass.hostel ?? '—'                                            },
              { label: 'Reason',          value: reasonLabel(pass.reason)                                      },
              { label: 'Details',         value: pass.reasonDetail ?? '—'                                      },
              { label: 'Out Time',        value: format(pass.outTime, 'EEE, MMM d · h:mm a')                  },
              { label: 'Return By',       value: format(pass.expectedReturn, 'EEE, MMM d · h:mm a')           },
              pass.exitTime  ? { label: 'Exited at',  value: format(pass.exitTime, 'EEE, MMM d · h:mm a')   } : null,
              pass.entryTime ? { label: 'Returned at', value: format(pass.entryTime, 'EEE, MMM d · h:mm a') } : null,
              pass.isLate    ? { label: 'Late Return', value: '⚠️ Yes — returned after expected time',        warn: true } : null,
            ].filter(Boolean).map((row: any) => (
              <div key={row.label} className="flex justify-between px-5 py-3 text-sm gap-4">
                <span className="text-text-muted font-medium flex-shrink-0">{row.label}</span>
                <span className={`text-right font-semibold ${row.mono ? 'font-mono' : ''} ${row.warn ? 'text-red-600' : 'text-text-primary'}`}>
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Warden note */}
        {pass.wardenNote && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">Warden Note</p>
            <p className="text-sm text-amber-800 italic">"{pass.wardenNote}"</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PassViewPage;
