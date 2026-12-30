import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X, AlertTriangle, CheckCircle2, ShieldAlert, Flag, Loader } from 'lucide-react';
import toast from 'react-hot-toast';
import { writeAuditLog } from '../../services/passService';
import { useAuthStore } from '../../store/authStore';

interface InvalidPassState {
  title?: string;
  reason?: string;
  passId?: string;
  studentName?: string;
}

/**
 * Generic "invalid pass" screen. Details are supplied by whoever navigates
 * here via `navigate('/guard/invalid', { state: { title, reason, passId } })`
 * — nothing is hardcoded.
 */
const GuardInvalidPassPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const [reported, setReported] = useState(false);
  const [reporting, setReporting] = useState(false);

  const state = (location.state ?? {}) as InvalidPassState;
  const params = new URLSearchParams(location.search);
  const title = state.title || params.get('title') || 'INVALID PASS';
  const reason = state.reason || params.get('reason') || 'This gate pass could not be validated.';
  const passId = state.passId || params.get('passId') || '';
  const studentName = state.studentName || params.get('studentName') || '';

  const handleReport = async () => {
    if (!user) return;
    setReporting(true);
    try {
      await writeAuditLog('incident_reported', passId || 'unknown', user.uid, 'guard', {
        guardName: user.name ?? 'Guard',
        hostelId: user.hostel ?? null,
        studentName: studentName || null,
        reason,
      });
      setReported(true);
      toast.success('Incident reported to the warden.');
    } catch {
      toast.error('Could not report the incident. Try again.');
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 page-enter bg-gradient-to-br from-[#2A0A1A] via-[#5B0F24] to-[#B91C3C] overflow-hidden">
      {/* Aurora glows */}
      <div className="pointer-events-none absolute -top-24 -left-20 h-80 w-80 rounded-full bg-rose-500/40 blur-[90px]" />
      <div className="pointer-events-none absolute -bottom-28 -right-16 h-96 w-96 rounded-full bg-orange-500/30 blur-[100px]" />
      <div className="pointer-events-none absolute inset-0 grid-overlay opacity-40" />

      <div className="relative flex flex-col items-center text-center max-w-sm w-full rounded-[36px] bg-white/[0.07] p-8 border border-white/15 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)] backdrop-blur-2xl">

        <div className="relative mb-6">
          <div className="absolute inset-0 rounded-[28px] bg-rose-400/50 blur-2xl animate-pulse" />
          <div className="relative w-24 h-24 rounded-[28px] bg-gradient-to-br from-rose-400 via-red-500 to-rose-700 text-white flex items-center justify-center shadow-[0_20px_40px_-12px_rgba(244,63,94,0.9)] ring-1 ring-white/30">
            <X size={56} strokeWidth={3} />
          </div>
        </div>

        <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.22em] text-rose-200/80 mb-2">
          <ShieldAlert size={12} /> Gate verification failed
        </p>
        <h1 className="text-[30px] leading-tight font-extrabold font-sora text-white tracking-[0.04em] mb-5">{title}</h1>

        <div className="w-full rounded-2xl bg-black/25 px-4 py-4 border border-white/10 mb-7">
          <p className="text-white font-extrabold text-[15px] flex items-center justify-center gap-2">
            <AlertTriangle size={18} className="text-amber-300" /> Pass Not Valid
          </p>
          <p className="text-rose-100/85 text-[13px] mt-1.5 leading-relaxed">{reason}</p>
          {studentName && (
            <p className="text-rose-100/70 text-[11.5px] font-semibold mt-2">Student: {studentName}</p>
          )}
          {passId && (
            <p className="text-rose-200/60 text-[10.5px] font-mono mt-1.5 break-all">Pass #{passId.slice(0, 12)}</p>
          )}
        </div>

        <div className="w-full space-y-3">
          <button
            onClick={() => navigate('/guard/home')}
            className="w-full h-16 rounded-2xl bg-white text-rose-700 font-extrabold font-sora text-lg tracking-wide hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-[0_18px_36px_-16px_rgba(255,255,255,0.6)]"
          >
            DISMISS
          </button>
          {reported ? (
            <div className="w-full h-14 flex items-center justify-center gap-2 text-emerald-200 font-extrabold text-[14px] rounded-2xl bg-emerald-400/10 border border-emerald-300/25">
              <CheckCircle2 size={18} /> Reported to Warden
            </div>
          ) : (
            <button
              onClick={handleReport}
              disabled={reporting}
              className="w-full h-14 rounded-2xl bg-white/[0.07] border border-white/20 text-white font-extrabold text-[14.5px] hover:bg-white/15 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 backdrop-blur"
            >
              {reporting ? <Loader size={17} className="animate-spin" /> : <Flag size={17} />}
              {reporting ? 'Reporting…' : 'Report to Warden'}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

export default GuardInvalidPassPage;
