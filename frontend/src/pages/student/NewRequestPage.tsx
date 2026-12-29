import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, addHours } from 'date-fns';
import {
  ArrowRight, ArrowLeft, Check, AlertTriangle, ShieldCheck, Copy, Mail,
  MessageCircle, Share2, CheckCircle2, ExternalLink, Link2, RefreshCw,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { REASONS } from '../../data/mockData';
import StepperProgress from '../../components/ui/StepperProgress';
import { createPass } from '../../services/passService';
import { passApi } from '../../lib/api';
import { buildApprovalMessage, buildMailtoUrl, buildWhatsAppUrl } from '../../utils/passUtils';
import toast from 'react-hot-toast';

interface CreatedPassInfo {
  id: string;
  url: string | null;
  tokenError: string | null;
  reason: string;
  reasonDetail: string;
  outTime: Date;
  expectedReturn: Date;
}

const NewRequestPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState<CreatedPassInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [retryingToken, setRetryingToken] = useState(false);

  const [formData, setFormData] = useState({
    reasonType: '',
    reasonDetail: '',
    outTime: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
    expectedReturn: format(addHours(new Date(), 4), "yyyy-MM-dd'T'HH:mm"),
  });

  const STEPS = [{ label: 'Details' }, { label: 'Reason & Time' }, { label: 'Review' }];

  const handleNext = () => setStep(s => Math.min(s + 1, 2));
  const handleBack = () => setStep(s => Math.max(s - 1, 0));

  // ── Time validation helpers ──────────────────────────────────────────────
  const outDate    = new Date(formData.outTime);
  const returnDate = new Date(formData.expectedReturn);
  const now        = new Date();
  const outInPast  = outDate < now;
  const returnBeforeOut = returnDate <= outDate;
  const step1HasTimeError = outInPast || returnBeforeOut;
  const step1Incomplete   = !formData.reasonType || !formData.reasonDetail || step1HasTimeError;

  const fetchShareLink = async (passId: string, info: Omit<CreatedPassInfo, 'id' | 'url' | 'tokenError'>) => {
    try {
      const res = await passApi.createParentToken(passId);
      // Use the same-origin approval page so the link always points at this deployment.
      const fallback = `${window.location.origin}/parent/approve/${passId}`;
      let url: string | null = null;
      if (res.parentApprovalUrl) {
        try {
          const parsed = new URL(res.parentApprovalUrl, window.location.origin);
          url = /^https?:$/.test(parsed.protocol) ? parsed.toString() : fallback;
        } catch {
          url = fallback;
        }
      }
      setCreated({ id: passId, url: url ?? fallback, tokenError: null, ...info });
    } catch (err: any) {
      setCreated({
        id: passId,
        url: null,
        tokenError: err?.message || 'Could not generate the parent approval link.',
        ...info,
      });
    }
  };

  const handleSubmit = async () => {
    if (!user) return;
    setIsSubmitting(true);
    try {
      const outTime = new Date(formData.outTime);
      const expectedReturn = new Date(formData.expectedReturn);
      const passId = await createPass({
        studentId: user.uid,
        studentName: user.name ?? 'Student',
        usn: user.usn,
        room: user.room,
        hostel: user.hostel,
        reason: formData.reasonType,
        reasonDetail: formData.reasonDetail,
        outTime,
        expectedReturn,
      });
      toast.success('Gate pass request submitted!');
      const info = {
        reason: formData.reasonType,
        reasonDetail: formData.reasonDetail,
        outTime,
        expectedReturn,
      };
      setCreated({ id: passId, url: null, tokenError: null, ...info });
      // Generate the secure parent magic-link in the background of the success screen.
      await fetchShareLink(passId, info);
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit request');
    } finally {
      setIsSubmitting(false);
    }
  };

  const retryToken = async () => {
    if (!created) return;
    setRetryingToken(true);
    await fetchShareLink(created.id, {
      reason: created.reason,
      reasonDetail: created.reasonDetail,
      outTime: created.outTime,
      expectedReturn: created.expectedReturn,
    });
    setRetryingToken(false);
  };

  // ── Success + share parent approval link ──────────────────────────────────
  if (created) {
    const shareCtx = {
      passId: created.id,
      url: created.url ?? '',
      studentName: user?.name,
      reason: created.reason,
      reasonDetail: created.reasonDetail,
      outTime: created.outTime,
      expectedReturn: created.expectedReturn,
    };
    const parentEmail = (user as any)?.parentEmail as string | undefined;
    const parentPhone = (user as any)?.parentPhone as string | undefined;
    const message = created.url ? buildApprovalMessage(shareCtx) : '';

    const copyLink = async () => {
      if (!created.url) return;
      try {
        await navigator.clipboard.writeText(created.url);
        setCopied(true);
        toast.success('Approval link copied');
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        toast.error('Could not copy automatically — select and copy the link manually.');
      }
    };

    const handleNativeShare = async () => {
      if (!created.url) return;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'PassMate — Parent Approval', text: message, url: created.url });
        } catch {
          // user dismissed share sheet
        }
      } else {
        copyLink();
      }
    };

    return (
      <div className="max-w-2xl mx-auto page-enter">
        <div className="bg-white rounded-2xl shadow-sm border border-border p-6 sm:p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={34} className="text-emerald-500" />
          </div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">Request Submitted!</h1>
          <p className="text-text-muted text-sm mt-2 max-w-md mx-auto">
            Your gate pass request is now with your parent for approval. Once approved, the warden
            will review it and your QR pass will be generated.
          </p>

          <div className="bg-bg-muted rounded-xl border border-border p-4 mt-6 text-left text-sm space-y-2">
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Pass ID</span>
              <span className="font-mono font-semibold text-text-primary">#{created.id.slice(0, 12)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Out</span>
              <span className="font-medium text-text-primary">{format(created.outTime, 'MMM d, h:mm a')}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Expected return</span>
              <span className="font-medium text-text-primary">{format(created.expectedReturn, 'MMM d, h:mm a')}</span>
            </div>
          </div>

          {/* Parent approval link */}
          <div className="mt-6 text-left">
            <h2 className="font-semibold font-sora text-text-primary flex items-center gap-2 mb-2">
              <Link2 size={16} className="text-accent-primary" /> Parent Approval Link
            </h2>
            {created.url ? (
              <>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={created.url}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 text-xs font-mono bg-bg-muted border border-border rounded-input px-3 py-2.5 text-text-secondary"
                  />
                  <button type="button" onClick={copyLink} className="btn btn-secondary px-3 h-10 text-sm gap-1.5">
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-text-muted mt-2">
                  Share this single-use link with your parent. They can approve or decline without logging in.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                  <a
                    href={parentEmail ? buildMailtoUrl(parentEmail, shareCtx) : `mailto:?subject=${encodeURIComponent(`Gate pass approval needed for ${user?.name ?? 'your ward'}`)}&body=${encodeURIComponent(message)}`}
                    className="btn btn-secondary h-11 text-sm gap-1.5"
                  >
                    <Mail size={15} /> Email
                  </a>
                  {parentPhone ? (
                    <a
                      href={buildWhatsAppUrl(parentPhone, shareCtx)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary h-11 text-sm gap-1.5"
                    >
                      <MessageCircle size={15} /> WhatsApp
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { navigator.clipboard.writeText(message).then(() => toast.success('Message copied')).catch(() => {}); }}
                      className="btn btn-secondary h-11 text-sm gap-1.5"
                    >
                      <MessageCircle size={15} /> Copy Message
                    </button>
                  )}
                  {parentPhone ? (
                    <a
                      href={`sms:+91${parentPhone.replace(/\D/g, '').slice(-10)}?body=${encodeURIComponent(message)}`}
                      className="btn btn-secondary h-11 text-sm gap-1.5"
                    >
                      <MessageCircle size={15} /> SMS
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={copyLink}
                      className="btn btn-secondary h-11 text-sm gap-1.5"
                    >
                      <Copy size={15} /> Copy Link
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="btn btn-primary h-11 text-sm gap-1.5"
                  >
                    <Share2 size={15} /> Share
                  </button>
                </div>

                {!parentEmail && !parentPhone && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3 flex items-start gap-1.5">
                    <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" />
                    No parent email or phone is on your profile. Add them in your profile so future approval links can be shared in one tap.
                  </p>
                )}
                {parentEmail && (
                  <p className="text-xs text-text-muted mt-2">Registered parent email: <span className="font-medium text-text-secondary">{parentEmail}</span></p>
                )}
              </>
            ) : created.tokenError ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
                <p className="flex items-start gap-2">
                  <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                  {created.tokenError}
                </p>
                <p className="text-xs text-red-600/80 mt-2">
                  Your request was saved. You can generate and share the link later from the pass page.
                </p>
                <button type="button" onClick={retryToken} disabled={retryingToken} className="btn btn-secondary h-9 px-3 text-xs gap-1.5 mt-3">
                  <RefreshCw size={13} className={retryingToken ? 'animate-spin' : ''} /> Retry generating link
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-text-muted bg-bg-muted border border-border rounded-xl px-4 py-3">
                <RefreshCw size={15} className="animate-spin" /> Generating secure approval link…
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mt-8">
            <button
              type="button"
              onClick={() => navigate(`/student/pass/${created.id}`)}
              className="btn btn-secondary flex-1 h-11 text-sm gap-1.5"
            >
              <ExternalLink size={15} /> View Pass
            </button>
            <button
              type="button"
              onClick={() => navigate('/student/dashboard')}
              className="btn btn-primary flex-1 h-11 text-sm"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto page-enter">
      <div className="mb-8">
        <h1 className="text-2xl font-bold font-sora text-text-primary">Request Gate Pass</h1>
        <p className="text-text-muted mt-1 text-sm">Fill in the details to generate a new gate pass request.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-border p-6 sm:p-8 mb-6">
        <div className="mb-8 hidden sm:block">
          <StepperProgress steps={STEPS} current={step} />
        </div>
        <div className="mb-6 sm:hidden text-sm font-semibold text-accent-primary">
          Step {step + 1} of 3: {STEPS[step].label}
        </div>

        {/* Step 0: Basic Details */}
        {step === 0 && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="bg-blue-50/50 rounded-lg p-4 border border-blue-100 flex gap-4">
              <ShieldCheck className="text-accent-primary flex-shrink-0" />
              <div>
                <p className="text-sm text-blue-900 font-medium">Auto-filled from your profile</p>
                <p className="text-xs text-blue-700/70 mt-1">Contact admin if these details are incorrect.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="float-label-group">
                <input type="text" value={user?.name ?? ''} disabled className="bg-bg-muted" />
                <label>Student Name</label>
              </div>
              <div className="float-label-group">
                <input type="text" value={user?.usn ?? user?.phone ?? ''} disabled className="bg-bg-muted" />
                <label>USN / Mobile</label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="float-label-group">
                <input type="text" value={user?.room ?? ''} disabled className="bg-bg-muted" />
                <label>Room Number</label>
              </div>
              <div className="float-label-group">
                <input type="text" value={user?.hostel ?? ''} disabled className="bg-bg-muted" />
                <label>Hostel Block</label>
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Reason and Time */}
        {step === 1 && (
          <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
            <div className="float-label-group">
              <select
                value={formData.reasonType}
                onChange={e => setFormData({ ...formData, reasonType: e.target.value })}
                className="appearance-none"
              >
                <option value="" disabled></option>
                {REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <label>Reason Category</label>
            </div>

            <div className="float-label-group">
              <textarea
                value={formData.reasonDetail}
                onChange={e => setFormData({ ...formData, reasonDetail: e.target.value })}
                rows={3}
                className="resize-none pt-6"
                placeholder="Briefly detail your reason for going out..."
              />
              <label>Specific Reason / Destination</label>
            </div>

            <div className="bg-amber-50/50 rounded-lg p-4 border border-amber-100 flex gap-4">
              <AlertTriangle className="text-amber-500 flex-shrink-0" size={20} />
              <p className="text-xs text-amber-800 leading-relaxed">
                Your pass needs parent approval first, then warden approval. After submitting, you'll get a
                secure link to share with your parent (no login required for them).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="float-label-group">
                <input
                  type="datetime-local"
                  value={formData.outTime}
                  onChange={e => setFormData({ ...formData, outTime: e.target.value })}
                  className={outInPast ? 'border-red-400 focus:border-red-500' : ''}
                />
                <label>Out Time</label>
                {outInPast && (
                  <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                    <AlertTriangle size={11} /> Out time cannot be in the past
                  </p>
                )}
              </div>
              <div className="float-label-group">
                <input
                  type="datetime-local"
                  value={formData.expectedReturn}
                  onChange={e => setFormData({ ...formData, expectedReturn: e.target.value })}
                  className={returnBeforeOut ? 'border-red-400 focus:border-red-500' : ''}
                />
                <label>Expected Return</label>
                {returnBeforeOut && (
                  <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                    <AlertTriangle size={11} /> Return time must be after out time
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Review */}
        {step === 2 && (
          <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
            <div className="bg-bg-muted rounded-xl p-6 border border-border space-y-4">
              <h3 className="font-semibold text-text-primary border-b border-border pb-2 mb-4">Request Summary</h3>
              <div className="grid grid-cols-2 gap-y-4 text-sm">
                <div>
                  <p className="text-text-muted text-xs mb-1">Reason</p>
                  <p className="font-medium text-text-primary">{REASONS.find(r => r.value === formData.reasonType)?.label}</p>
                </div>
                <div>
                  <p className="text-text-muted text-xs mb-1">Details</p>
                  <p className="font-medium text-text-primary truncate" title={formData.reasonDetail}>{formData.reasonDetail}</p>
                </div>
                <div>
                  <p className="text-text-muted text-xs mb-1">Out Time</p>
                  <p className="font-medium text-text-primary">{format(new Date(formData.outTime), 'MMM d, h:mm a')}</p>
                </div>
                <div>
                  <p className="text-text-muted text-xs mb-1">Expected Return</p>
                  <p className="font-medium text-text-primary">{format(new Date(formData.expectedReturn), 'MMM d, h:mm a')}</p>
                </div>
              </div>
            </div>

            <div className="bg-emerald-50 rounded-lg p-4 border border-emerald-100">
              <p className="text-sm text-emerald-800 font-medium mb-2">Approval Flow:</p>
              <ol className="list-decimal list-inside text-xs text-emerald-700/80 space-y-1 ml-1">
                <li>Request is submitted and a secure parent approval link is generated</li>
                <li>Share the link with your parent — they approve or decline (no login needed)</li>
                <li>After parent approval, the Warden reviews and approves the request</li>
                <li>QR Code is generated immediately upon Warden approval</li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between items-center">
        <button onClick={handleBack} disabled={step === 0 || isSubmitting} className="btn btn-ghost disabled:opacity-0">
          <ArrowLeft size={16} /> Back
        </button>

        {step < 2 ? (
          <button
            onClick={handleNext}
            disabled={step === 1 && step1Incomplete}
            className="btn btn-primary min-w-[120px]"
          >
            Next <ArrowRight size={16} />
          </button>
        ) : (
          <button onClick={handleSubmit} disabled={isSubmitting} className="btn btn-success min-w-[150px]">
            {isSubmitting ? 'Submitting...' : <><Check size={16} /> Submit Request</>}
          </button>
        )}
      </div>
    </div>
  );
};

export default NewRequestPage;
