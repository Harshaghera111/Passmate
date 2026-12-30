import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ShieldAlert, CheckCircle2, Loader, User, Zap, ArrowLeft, Clock, Ticket, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { fetchUsers, type UserRecord } from '../../services/userService';
import { createEmergencyPass } from '../../services/passService';
import { format } from 'date-fns';

interface IssuedPass {
  id: string;
  studentName: string;
  usn?: string;
  durationHours: number;
  expectedReturn: Date;
}

const WardenEmergencyPage: React.FC = () => {
  const { user } = useAuthStore();
  const [usn, setUsn] = useState('');
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('2');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [student, setStudent] = useState<UserRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [issued, setIssued] = useState<IssuedPass | null>(null);

  const lookupStudent = async (): Promise<UserRecord | null> => {
    const query = usn.trim().toUpperCase();
    if (!query) return null;
    setLookingUp(true);
    setLookupError(null);
    try {
      // Wardens can only read (and issue passes for) students of their own
      // hostel, so scope the Firestore query itself — an unscoped query is
      // rejected by the security rules.
      const wardenScope = user?.role === 'warden' && user.hostel
        ? { role: 'student' as const, hostel: user.hostel }
        : { role: 'student' as const };
      const all = await fetchUsers(wardenScope);
      const scoped = user?.role === 'warden'
        ? all.filter((s) => s.hostel === user.hostel)
        : all;
      const match = scoped.find(
        (s) =>
          (s.usn || '').toUpperCase() === query ||
          s.uid.toUpperCase() === query
      );
      if (!match) {
        setStudent(null);
        setLookupError(
          all.some((s) => (s.usn || '').toUpperCase() === query)
            ? 'That student belongs to a different hostel. You can only issue passes for your hostel.'
            : 'No student found with that USN. Check the USN and try again.'
        );
        return null;
      }
      if (match.suspended) {
        setStudent(null);
        setLookupError('This student is suspended. Reactivate the account from the admin panel first.');
        return null;
      }
      setStudent(match);
      return match;
    } catch (err: any) {
      setLookupError(err?.message || 'Failed to look up the student.');
      return null;
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!usn.trim() || !reason.trim()) return;

    setIsSubmitting(true);
    try {
      // Always re-resolve the student at submit time so the issued pass is bound
      // to a real Firestore user document (and the warden's hostel scope).
      const target = student && (student.usn || '').toUpperCase() === usn.trim().toUpperCase()
        ? student
        : await lookupStudent();
      if (!target) {
        if (!lookupError) toast.error('Student not found.');
        return;
      }

      const hours = Number(duration) || 2;
      const passId = await createEmergencyPass({
        student: {
          uid: target.uid,
          name: target.name,
          usn: target.usn,
          room: target.room,
          hostel: target.hostel,
        },
        reasonDetail: reason.trim(),
        durationHours: hours,
        issuedBy: { uid: user.uid, name: user.name, role: user.role },
      });

      setIssued({
        id: passId,
        studentName: target.name || 'Student',
        usn: target.usn,
        durationHours: hours,
        expectedReturn: new Date(Date.now() + hours * 60 * 60 * 1000),
      });
      setUsn('');
      setReason('');
      setStudent(null);
      toast.success('Emergency pass issued and audited.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to issue emergency pass.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (issued) {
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
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-emerald-600 mb-2">Override approved</p>
            <h1 className="text-[26px] sm:text-[30px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
              Emergency Pass Issued
            </h1>
            <p className="text-text-secondary text-sm mt-2.5 max-w-md mx-auto leading-relaxed">
              An immediately-approved pass has been created for <span className="font-bold text-text-primary">{issued.studentName}</span>
              {issued.usn ? ` (${issued.usn})` : ''}. It is valid for {issued.durationHours} hour{issued.durationHours === 1 ? '' : 's'}.
            </p>

            <div className="relative mt-6 rounded-[22px] bg-gradient-ink text-white p-5 text-left overflow-hidden shadow-[0_20px_40px_-22px_rgba(20,17,43,0.75)]">
              <div className="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full bg-fuchsia-500/40 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-indigo-500/40 blur-2xl" />
              <div className="relative flex items-center justify-between gap-3 mb-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-indigo-200/70">
                  <Ticket size={12} /> Emergency Gate Pass
                </span>
                <span className="font-mono text-[11px] bg-white/10 border border-white/15 rounded-full px-2.5 py-0.5 text-white/80">
                  #{issued.id.slice(0, 12)}
                </span>
              </div>
              <div className="relative grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Valid until</p>
                  <p className="font-bold font-sora text-[15px] mt-1">{format(issued.expectedReturn, 'MMM d, h:mm a')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-200/60">Approved by</p>
                  <p className="font-bold font-sora text-[15px] mt-1">{user?.name ?? 'Warden'}</p>
                </div>
              </div>
              <div className="relative mt-3 pt-3 border-t border-dashed border-white/15 text-[11.5px] text-indigo-100/75 flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-300" /> Emergency override · recorded in audit log
              </div>
            </div>

            <p className="text-xs text-text-muted mt-4 leading-relaxed">
              The student can now open the pass in their dashboard to show the QR code at the gate.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              <button onClick={() => setIssued(null)} className="btn btn-secondary flex-1 h-11 text-sm">
                Issue Another Pass
              </button>
              <Link to="/warden/dashboard" className="btn btn-primary flex-1 h-11 text-sm">
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto page-enter">
      <div className="mb-7">
        <Link to="/warden/dashboard" className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[11.5px] font-bold text-text-secondary hover:text-text-primary shadow-sm mb-2.5 transition-colors w-fit">
          <ArrowLeft size={13} /> Back to Dashboard
        </Link>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
          Emergency <span className="text-gradient">Override</span>
        </h1>
        <p className="text-text-secondary mt-1.5 text-sm">Issue an immediate gate pass, bypassing parent approval.</p>
      </div>

      <div className="relative overflow-hidden rounded-[26px] bg-gradient-ink text-white p-5 sm:p-6 mb-6 shadow-[0_24px_50px_-28px_rgba(20,17,43,0.8)]">
        <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-rose-500/45 blur-[60px]" />
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-amber-500/35 blur-[60px]" />
        <div className="relative flex gap-4 items-start">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 text-white flex flex-shrink-0 items-center justify-center shadow-[0_12px_24px_-10px_rgba(244,63,94,0.8)] ring-1 ring-white/25">
            <AlertTriangle size={24} />
          </div>
          <div>
            <h3 className="font-extrabold font-sora text-lg tracking-tight">Use with caution</h3>
            <p className="text-indigo-100/75 text-[13px] mt-1 leading-relaxed">
              This action immediately generates an approved Gate Pass for the student without parent consent.
              <strong className="text-white"> This event will be logged and audited by the Administration.</strong>
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="relative overflow-hidden rounded-[30px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_24px_60px_-32px_rgba(76,29,149,0.4)] p-6 sm:p-8 space-y-6">
        <div className="pointer-events-none absolute -top-24 -right-20 h-56 w-56 rounded-full bg-rose-400/10 blur-[70px]" />

        <div className="relative grid grid-cols-1 gap-6">
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-2.5">
              Student lookup <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-2 items-end">
              <div className="float-label-group flex-1">
                <input
                  type="text"
                  value={usn}
                  onChange={(e) => {
                    setUsn(e.target.value.toUpperCase());
                    setStudent(null);
                    setLookupError(null);
                  }}
                  onBlur={() => { if (usn.trim() && !student && !lookingUp) lookupStudent(); }}
                  placeholder=" "
                  required
                />
                <label>Student USN / ID</label>
              </div>
              <button
                type="button"
                onClick={lookupStudent}
                disabled={!usn.trim() || lookingUp}
                className="btn btn-secondary h-[50px] px-4 text-sm gap-1.5 disabled:opacity-50"
              >
                {lookingUp ? <Loader size={15} className="animate-spin" /> : <User size={15} />}
                Verify
              </button>
            </div>
            {student && (
              <div className="mt-3 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 px-4 py-3 text-sm flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                  <CheckCircle2 size={17} />
                </span>
                <div className="min-w-0">
                  <p className="font-extrabold text-emerald-900 text-[13.5px] truncate">{student.name}</p>
                  <p className="text-xs text-emerald-700/80 font-semibold">
                    {student.usn || '—'} · Room {student.room || '—'} · {student.hostel || '—'}
                  </p>
                </div>
              </div>
            )}
            {lookupError && (
              <p className="mt-2.5 text-[12.5px] font-semibold text-rose-600 flex items-start gap-1.5">
                <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {lookupError}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-2.5">
              Time limit
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { v: '1', label: '1 hour' },
                { v: '2', label: '2 hours' },
                { v: '4', label: '4 hours' },
                { v: '8', label: '8 hours' },
                { v: '24', label: '24 hours' },
              ].map(opt => {
                const active = duration === opt.v;
                return (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setDuration(opt.v)}
                    className={[
                      'inline-flex items-center gap-1.5 rounded-xl px-3.5 h-10 text-[12.5px] font-extrabold border transition-all duration-200',
                      active
                        ? 'border-transparent bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                        : 'border-border/80 bg-white/80 text-text-secondary hover:border-brand-300 hover:text-text-primary',
                    ].join(' ')}
                  >
                    <Clock size={13} /> {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="float-label-group">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder=" "
              rows={3}
              className="resize-none pt-6"
              required
            />
            <label>Specific reason / medical emergency details</label>
          </div>
        </div>

        <div className="relative rounded-2xl bg-bg-muted/70 border border-border/70 p-4 flex items-center justify-between text-sm gap-3">
          <div className="min-w-0">
            <p className="text-text-muted text-[10px] font-extrabold uppercase tracking-[0.14em] mb-1">Authorized by</p>
            <p className="font-extrabold text-text-primary flex items-center gap-2 truncate">
              <ShieldAlert size={14} className="text-brand-600 flex-shrink-0" /> {user?.name ?? 'Warden'}
            </p>
          </div>
          <p className="font-mono text-[11px] font-semibold text-text-secondary bg-white px-3 py-1.5 rounded-lg border border-border/80 border-dashed whitespace-nowrap">
            {user?.hostel || 'All hostels'}
          </p>
        </div>

        <button
          type="submit"
          disabled={!usn.trim() || !reason.trim() || isSubmitting}
          className="btn btn-danger w-full h-13 min-h-[52px] text-[15px] font-extrabold rounded-2xl group disabled:opacity-50 disabled:shadow-none"
        >
          {isSubmitting ? (
            <><Loader size={18} className="animate-spin" /> Issuing &amp; auditing…</>
          ) : (
            <><Zap size={19} className="group-hover:scale-110 transition-transform" /> Issue Emergency Pass</>
          )}
        </button>
      </form>
    </div>
  );
};

export default WardenEmergencyPage;
