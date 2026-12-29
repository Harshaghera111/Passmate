import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X, AlertTriangle, CheckCircle2 } from 'lucide-react';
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
    <div className="fixed inset-0 bg-red-600 flex flex-col items-center justify-center p-6 page-enter z-50">
      <div className="flex flex-col items-center text-center max-w-sm w-full bg-red-700/50 p-8 rounded-[40px] border border-red-500 shadow-2xl backdrop-blur-sm">

        <div className="w-24 h-24 bg-white text-red-600 rounded-full flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(255,255,255,0.3)] animate-pulse">
          <X size={64} strokeWidth={3} />
        </div>

        <h1 className="text-4xl font-black font-sora text-white tracking-widest mb-4">{title}</h1>

        <div className="bg-red-800/80 px-4 py-3 rounded-xl border border-red-500/50 mb-8 w-full">
          <p className="text-white font-bold text-lg flex items-center justify-center gap-2">
            <AlertTriangle size={20} className="text-amber-400" /> Pass Not Valid
          </p>
          <p className="text-red-100 text-sm mt-1">{reason}</p>
          {studentName && <p className="text-red-200 text-xs mt-1">Student: {studentName}</p>}
          {passId && <p className="text-red-200/70 text-[11px] font-mono mt-1">Pass #{passId.slice(0, 12)}</p>}
        </div>

        <div className="w-full space-y-4">
          <button
            onClick={() => navigate('/guard/home')}
            className="w-full h-16 bg-white text-red-600 font-black text-xl rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-lg"
          >
            DISMISS
          </button>
          {reported ? (
            <div className="w-full h-14 flex items-center justify-center gap-2 text-emerald-200 font-bold">
              <CheckCircle2 size={18} /> Reported to Warden
            </div>
          ) : (
            <button
              onClick={handleReport}
              disabled={reporting}
              className="w-full h-14 bg-transparent border-2 border-white/30 text-white font-bold text-lg rounded-2xl hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {reporting ? 'Reporting…' : 'Report to Warden'}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

export default GuardInvalidPassPage;
