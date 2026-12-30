import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, addHours } from 'date-fns';
import {
  ArrowRight, ArrowLeft, Check, AlertTriangle, ShieldCheck, Copy, Mail,
  MessageCircle, Share2, CheckCircle2, ExternalLink, Link2, RefreshCw,
  Home, HeartPulse, User as UserIcon, CalendarDays, Sparkles, Clock, MapPin,
  Building2, BadgeCheck, Ticket, Lock, HeartHandshake,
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

const REASON_META: Record<string, { icon: React.ReactNode; grad: string; hint: string }> = {
  home_visit: { icon: <Home size={18} />, grad: 'from-sky-400 to-indigo-500', hint: 'Heading home' },
  medical:    { icon: <HeartPulse size={18} />, grad: 'from-rose-400 to-pink-600', hint: 'Clinic or hospital' },
  personal:   { icon: <UserIcon size={18} />, grad: 'from-amber-400 to-orange-500', hint: 'Errands & personal work' },
  event:      { icon: <CalendarDays size={18} />, grad: 'from-violet-500 to-fuchsia-500', hint: 'College or club event' },
  other:      { icon: <Sparkles size={18} />, grad: 'from-emerald-400 to-teal-500', hint: 'Anything else' },
};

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
        <div className="relative overflow-hidden rounded-[30px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_30px_70px_-34px_rgba(76,29,149,0.45)] p-6 sm:p-8 text-center">
          <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full bg-emerald-400/25 blur-[70px]" />
          <div className="pointer-events-none absolute inset-0 grid-overlay-ink opacity-60" />

          <div className="relative">
            <div className="relative w-[72px] h-[72px] mx-auto mb-5">
              <div className="absolute inset-0 rounded-[24px] bg-emerald-400/40 blur-xl animate-pulse" />
              <div className="relative w-full h-full rounded-[24px] bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 text-white flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(16,185,129,0.8)] ring-1 ring-white/40">
                <CheckCircle2 size={36} />
              </div>
            </div>
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-emerald-600 mb-2">Request received</p>
            <h1 className="text-[28px] sm:text-[32px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">Request Submitted!</h1>
            <p className="text-text-secondary text-sm mt-2.5 max-w-md mx-auto leading-relaxed">
              Your gate pass request is now with your parent for approval. Once approved, the warden
              will review it and your QR pass will be generated.
            </p>

            {/* Ticket summary */}
            <div className="relative mt-6 rounded-[22px] bg-gradient-ink text-white p-5 text-left overflow-hidden shadow-[0_20px_40px_-22px_rgba(20,17,43,0.75)]">
              <div className="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full bg-fuchsia-500/40 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-indigo-500/40 blur-2xl" />
              <div className="relative flex items-center justify-between gap-3 mb-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-indigo-200/70">
                  <Ticket size={12} /> Gate Pass Request
                </span>
                <span className="font-mono text-[11px] bg-white/10 border border-white/15 rounded-full px-2.5 py-0.5 text-white/80">
                  #{created.id.slice(0, 12)}
                </span>
              </div>
              <div className="relative grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Out</p>
                  <p className="font-bold font-sora text-[15px] mt-1">{format(created.outTime, 'MMM d, h:mm a')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Expected return</p>
                  <p className="font-bold font-sora text-[15px] mt-1">{format(created.expectedReturn, 'MMM d, h:mm a')}</p>
                </div>
              </div>
              <div className="relative mt-3 pt-3 border-t border-dashed border-white/15 text-[12px] text-indigo-100/75">
                {REASONS.find(r => r.value === created.reason)?.label || created.reason}
                {created.reasonDetail ? ` · ${created.reasonDetail}` : ''}
              </div>
            </div>

            {/* Parent approval link */}
            <div className="mt-6 text-left">
              <h2 className="font-extrabold font-sora text-text-primary flex items-center gap-2 mb-2.5">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
                  <Link2 size={15} />
                </span>
                Parent Approval Link
                <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-600 bg-emerald-50 border border-emerald-200/80 rounded-full px-2 py-0.5">
                  <Lock size={10} /> Single-use
                </span>
              </h2>
              {created.url ? (
                <>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={created.url}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Parent approval link"
                      className="flex-1 min-w-0 text-xs font-mono bg-bg-muted/70 border border-border rounded-xl px-3.5 py-2.5 text-text-secondary focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
                    />
                    <button type="button" onClick={copyLink} className="btn btn-secondary px-4 h-10 text-sm">
                      {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-xs text-text-muted mt-2">
                    Share this single-use link with your parent. They can approve or decline without logging in.
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                    <a
                      href={parentEmail ? buildMailtoUrl(parentEmail, shareCtx) : `mailto:?subject=${encodeURIComponent(`Gate pass approval needed for ${user?.name ?? 'your ward'}`)}&body=${encodeURIComponent(message)}`}
                      className="btn btn-secondary h-11 text-sm"
                    >
                      <Mail size={15} /> Email
                    </a>
                    {parentPhone ? (
                      <a
                        href={buildWhatsAppUrl(parentPhone, shareCtx)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary h-11 text-sm"
                      >
                        <MessageCircle size={15} /> WhatsApp
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { navigator.clipboard.writeText(message).then(() => toast.success('Message copied')).catch(() => {}); }}
                        className="btn btn-secondary h-11 text-sm"
                      >
                        <MessageCircle size={15} /> Copy Message
                      </button>
                    )}
                    {parentPhone ? (
                      <a
                        href={`sms:+91${parentPhone.replace(/\D/g, '').slice(-10)}?body=${encodeURIComponent(message)}`}
                        className="btn btn-secondary h-11 text-sm"
                      >
                        <MessageCircle size={15} /> SMS
                      </a>
                    ) : (
                      <button type="button" onClick={copyLink} className="btn btn-secondary h-11 text-sm">
                        <Copy size={15} /> Copy Link
                      </button>
                    )}
                    <button type="button" onClick={handleNativeShare} className="btn btn-primary h-11 text-sm">
                      <Share2 size={15} /> Share
                    </button>
                  </div>

                  {!parentEmail && !parentPhone && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3.5 py-2.5 mt-3 flex items-start gap-2">
                      <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                      No parent email or phone is on your profile. Add them in your profile so future approval links can be shared in one tap.
                    </p>
                  )}
                  {parentEmail && (
                    <p className="text-xs text-text-muted mt-2">
                      Registered parent email: <span className="font-semibold text-text-secondary">{parentEmail}</span>
                    </p>
                  )}
                </>
              ) : created.tokenError ? (
                <div className="bg-rose-50 border border-rose-200/80 rounded-2xl p-4 text-sm text-rose-700">
                  <p className="flex items-start gap-2 font-semibold">
                    <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                    {created.tokenError}
                  </p>
                  <p className="text-xs text-rose-600/80 mt-1.5">
                    Your request was saved. You can generate and share the link later from the pass page.
                  </p>
                  <button type="button" onClick={retryToken} disabled={retryingToken} className="btn btn-secondary h-9 px-3.5 text-xs mt-3">
                    <RefreshCw size={13} className={retryingToken ? 'animate-spin' : ''} /> Retry generating link
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 text-sm text-text-secondary bg-bg-muted/70 border border-border rounded-xl px-4 py-3">
                  <RefreshCw size={15} className="animate-spin text-brand-600" /> Generating secure approval link…
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-7">
              <button type="button" onClick={() => navigate(`/student/pass/${created.id}`)} className="btn btn-secondary flex-1 h-11 text-sm">
                <ExternalLink size={15} /> View Pass
              </button>
              <button type="button" onClick={() => navigate('/student/dashboard')} className="btn btn-primary flex-1 h-11 text-sm">
                Go to Dashboard <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const selectedReason = REASONS.find(r => r.value === formData.reasonType);

  return (
    <div className="max-w-3xl mx-auto page-enter">
      {/* Header */}
      <div className="mb-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
          <Ticket size={12} className="text-fuchsia-500" /> New Gate Pass
        </span>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
          Plan your <span className="text-gradient">next exit</span>
        </h1>
        <p className="text-text-secondary mt-1.5 text-sm">Fill in the details to generate a new gate pass request.</p>
      </div>

      <div className="relative rounded-[30px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_24px_60px_-32px_rgba(76,29,149,0.4)] p-5 sm:p-8 mb-6 overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-20 h-56 w-56 rounded-full bg-fuchsia-400/15 blur-[70px]" />

        <div className="relative mb-8 pb-7 border-b border-border/70">
          <div className="hidden sm:block">
            <StepperProgress steps={STEPS} current={step} />
          </div>
          <div className="sm:hidden text-sm font-extrabold text-brand-700">
            Step {step + 1} of 3 · {STEPS[step].label}
          </div>
        </div>

        {/* Step 0: Basic Details */}
        {step === 0 && (
          <div className="space-y-6 animate-pop-in">
            {/* Identity banner */}
            <div className="relative overflow-hidden rounded-[22px] bg-gradient-ink text-white p-5 sm:p-6 shadow-[0_20px_44px_-24px_rgba(20,17,43,0.75)]">
              <div className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-indigo-500/50 blur-[60px]" />
              <div className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-fuchsia-500/40 blur-[60px]" />
              <div className="relative flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 ring-2 ring-white/25 flex items-center justify-center text-lg font-extrabold font-sora shadow-lg flex-shrink-0">
                  {(user?.name ?? 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-200/70">Requesting as</p>
                  <p className="font-extrabold font-sora text-xl tracking-tight truncate">{user?.name ?? 'Student'}</p>
                  <p className="text-[12px] text-indigo-100/70 font-mono mt-0.5">{user?.usn ?? user?.phone ?? '—'}</p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 border border-emerald-300/25 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-emerald-300">
                  <BadgeCheck size={12} /> Auto-filled
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {[
                { label: 'Student Name', value: user?.name ?? '—', icon: <UserIcon size={16} />, grad: 'from-sky-400 to-indigo-500' },
                { label: 'USN / Mobile', value: user?.usn ?? user?.phone ?? '—', icon: <BadgeCheck size={16} />, grad: 'from-violet-500 to-fuchsia-500' },
                { label: 'Room Number', value: user?.room ?? '—', icon: <MapPin size={16} />, grad: 'from-amber-400 to-orange-500' },
                { label: 'Hostel Block', value: user?.hostel ?? '—', icon: <Building2 size={16} />, grad: 'from-emerald-400 to-teal-500' },
              ].map((f) => (
                <div key={f.label} className="flex items-center gap-3.5 rounded-2xl border border-border/80 bg-white/80 px-4 py-3.5">
                  <span className={`w-10 h-10 rounded-xl bg-gradient-to-br ${f.grad} text-white flex items-center justify-center flex-shrink-0 shadow-[0_8px_18px_-10px_rgba(99,102,241,0.7)]`}>
                    {f.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-text-muted">{f.label}</p>
                    <p className="text-[14px] font-bold text-text-primary truncate mt-0.5">{f.value}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-brand-50/70 border border-brand-200/60 px-4 py-3.5">
              <span className="w-8 h-8 rounded-xl bg-white text-brand-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                <ShieldCheck size={16} />
              </span>
              <div>
                <p className="text-[13px] text-ink-800 font-bold">Auto-filled from your verified profile</p>
                <p className="text-xs text-text-secondary mt-0.5">Spotted a mistake? Contact your admin to update these details.</p>
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Reason and Time */}
        {step === 1 && (
          <div className="space-y-6 animate-pop-in">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-2.5">
                Why are you heading out? <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {REASONS.map((r) => {
                  const meta = REASON_META[r.value] ?? REASON_META.other;
                  const selected = formData.reasonType === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setFormData({ ...formData, reasonType: r.value })}
                      aria-pressed={selected}
                      className={[
                        'relative flex items-center gap-3 rounded-2xl p-3 text-left border transition-all duration-200 group',
                        selected
                          ? 'border-transparent bg-white shadow-[0_14px_30px_-16px_rgba(99,102,241,0.65)] ring-2 ring-brand-500'
                          : 'border-border/80 bg-white/70 hover:border-brand-300 hover:shadow-sm hover:-translate-y-0.5',
                      ].join(' ')}
                    >
                      <span className={`w-9 h-9 rounded-xl bg-gradient-to-br ${meta.grad} text-white flex items-center justify-center flex-shrink-0 shadow-sm transition-transform group-hover:scale-105`}>
                        {meta.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-extrabold text-text-primary leading-tight">{r.label}</span>
                        <span className="block text-[10.5px] text-text-muted truncate mt-0.5">{meta.hint}</span>
                      </span>
                      {selected && (
                        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white flex items-center justify-center shadow-md">
                          <Check size={11} strokeWidth={3.5} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="float-label-group">
              <textarea
                value={formData.reasonDetail}
                onChange={e => setFormData({ ...formData, reasonDetail: e.target.value })}
                rows={3}
                maxLength={200}
                className="resize-none"
                placeholder=" "
              />
              <label>Specific reason / destination *</label>
              <span className="absolute right-3 bottom-2 text-[10.5px] font-semibold text-text-muted">{formData.reasonDetail.length}/200</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="float-label-group">
                  <input
                    type="datetime-local"
                    value={formData.outTime}
                    onChange={e => setFormData({ ...formData, outTime: e.target.value })}
                    className={outInPast ? '!border-rose-400 !focus:border-rose-500' : ''}
                  />
                  <label>Out Time</label>
                </div>
                {outInPast && (
                  <p className="text-rose-600 text-xs mt-1.5 flex items-center gap-1 font-semibold">
                    <AlertTriangle size={11} /> Out time cannot be in the past
                  </p>
                )}
              </div>
              <div>
                <div className="float-label-group">
                  <input
                    type="datetime-local"
                    value={formData.expectedReturn}
                    onChange={e => setFormData({ ...formData, expectedReturn: e.target.value })}
                    className={returnBeforeOut ? '!border-rose-400 !focus:border-rose-500' : ''}
                  />
                  <label>Expected Return</label>
                </div>
                {returnBeforeOut && (
                  <p className="text-rose-600 text-xs mt-1.5 flex items-center gap-1 font-semibold">
                    <AlertTriangle size={11} /> Return time must be after out time
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-amber-50/80 border border-amber-200/70 px-4 py-3.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                <HeartHandshake size={16} />
              </span>
              <p className="text-xs text-amber-900/85 leading-relaxed">
                Your pass needs <strong>parent approval</strong> first, then <strong>warden approval</strong>. After submitting, you'll get a
                secure link to share with your parent — no login required for them.
              </p>
            </div>
          </div>
        )}

        {/* Step 2: Review */}
        {step === 2 && (
          <div className="space-y-5 animate-pop-in">
            <div className="relative overflow-hidden rounded-[24px] bg-gradient-ink text-white p-5 sm:p-6 shadow-[0_24px_50px_-26px_rgba(20,17,43,0.8)]">
              <div className="pointer-events-none absolute -top-20 -right-12 h-48 w-48 rounded-full bg-fuchsia-500/45 blur-[60px]" />
              <div className="pointer-events-none absolute -bottom-20 -left-12 h-48 w-48 rounded-full bg-indigo-500/45 blur-[60px]" />
              <div className="relative">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-indigo-200/70">
                    <Ticket size={12} /> Request Summary
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10px] font-bold text-indigo-100">
                    <Clock size={11} /> Awaiting approval
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Reason</p>
                    <p className="font-bold font-sora text-[15px] mt-1 flex items-center gap-2">
                      {formData.reasonType && <span className="text-base">{REASON_META[formData.reasonType]?.icon}</span>}
                      {selectedReason?.label || '—'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Details</p>
                    <p className="font-semibold text-[13.5px] mt-1 text-white/90 line-clamp-2" title={formData.reasonDetail}>{formData.reasonDetail || '—'}</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Out Time</p>
                    <p className="font-bold font-sora text-[15px] mt-1">{format(new Date(formData.outTime), 'MMM d, h:mm a')}</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Expected Return</p>
                    <p className="font-bold font-sora text-[15px] mt-1">{format(new Date(formData.expectedReturn), 'MMM d, h:mm a')}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-[22px] bg-white/80 border border-border/80 p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-4">How approval works</p>
              <ol className="space-y-3">
                {[
                  { t: 'Request submitted', d: 'A secure parent approval link is generated instantly.', grad: 'from-indigo-500 to-violet-500' },
                  { t: 'Parent approves', d: 'Share the link — your parent approves or declines without logging in.', grad: 'from-violet-500 to-fuchsia-500' },
                  { t: 'Warden reviews', d: 'After parent approval, the warden gives the final green light.', grad: 'from-fuchsia-500 to-rose-500' },
                  { t: 'QR pass ready', d: 'Your QR code is generated immediately — scan it at the gate.', grad: 'from-emerald-400 to-teal-500' },
                ].map((s, i) => (
                  <li key={s.t} className="flex items-start gap-3">
                    <span className={`w-7 h-7 rounded-full bg-gradient-to-br ${s.grad} text-white flex items-center justify-center text-[11px] font-extrabold flex-shrink-0 shadow-sm`}>
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-extrabold text-text-primary leading-tight">{s.t}</p>
                      <p className="text-xs text-text-secondary mt-0.5">{s.d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between items-center gap-3">
        <button onClick={handleBack} disabled={step === 0 || isSubmitting} className="btn btn-secondary h-11 px-5 disabled:opacity-0">
          <ArrowLeft size={16} /> Back
        </button>

        {step < 2 ? (
          <button
            onClick={handleNext}
            disabled={step === 1 && step1Incomplete}
            className="btn btn-primary min-w-[130px] h-11 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
          >
            Continue <ArrowRight size={16} />
          </button>
        ) : (
          <button onClick={handleSubmit} disabled={isSubmitting} className="btn btn-success min-w-[170px] h-11 text-[14.5px] disabled:opacity-60">
            {isSubmitting ? (
              <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Submitting…</>
            ) : (
              <><Check size={16} /> Submit Request</>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default NewRequestPage;
