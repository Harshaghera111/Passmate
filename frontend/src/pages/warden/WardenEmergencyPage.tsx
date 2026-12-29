import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ShieldAlert, CheckCircle2, Loader, User } from 'lucide-react';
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
        <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-6 sm:p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={34} className="text-emerald-500" />
          </div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">Emergency Pass Issued</h1>
          <p className="text-text-muted text-sm mt-2">
            An immediately-approved pass has been created for <span className="font-semibold text-text-primary">{issued.studentName}</span>
            {issued.usn ? ` (${issued.usn})` : ''}. It is valid for {issued.durationHours} hour{issued.durationHours === 1 ? '' : 's'}.
          </p>
          <div className="bg-bg-muted border border-border rounded-xl p-4 mt-5 text-left text-sm space-y-2">
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Pass ID</span>
              <span className="font-mono font-semibold text-text-primary">#{issued.id}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Valid until</span>
              <span className="font-medium text-text-primary">{format(issued.expectedReturn, 'MMM d, h:mm a')}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-text-muted">Approved by</span>
              <span className="font-medium text-text-primary">{user?.name ?? 'Warden'} (emergency override)</span>
            </div>
          </div>
          <p className="text-xs text-text-muted mt-4">
            The student can now open the pass in their dashboard to show the QR code at the gate.
            This action has been recorded in the audit log.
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
    );
  }

  return (
    <div className="max-w-2xl mx-auto page-enter">
      <div className="mb-6">
        <h1 className="text-2xl font-bold font-sora text-text-primary">Emergency Override</h1>
        <p className="text-text-muted mt-1 text-sm">Issue an immediate gate pass, bypassing parent approval.</p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 mb-8 shadow-sm">
        <div className="flex gap-4">
          <div className="w-12 h-12 bg-amber-100 rounded-full flex flex-shrink-0 items-center justify-center text-amber-600">
            <AlertTriangle size={24} />
          </div>
          <div>
            <h3 className="font-bold text-amber-900 text-lg">Use with caution</h3>
            <p className="text-amber-700 text-sm mt-1 leading-relaxed">
              This action immediately generates an approved Gate Pass for the student without parent consent.
              <strong> This event will be logged and audited by the Administration.</strong>
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-border shadow-sm p-6 sm:p-8 space-y-6">

        <div className="grid grid-cols-1 gap-6">
          <div>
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
                className="btn btn-secondary h-12 px-4 text-sm gap-1.5 disabled:opacity-50"
              >
                {lookingUp ? <Loader size={15} className="animate-spin" /> : <User size={15} />}
                Verify
              </button>
            </div>
            {student && (
              <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm flex items-center gap-3">
                <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-emerald-900">{student.name}</p>
                  <p className="text-xs text-emerald-700">
                    {student.usn || '—'} · Room {student.room || '—'} · {student.hostel || '—'}
                  </p>
                </div>
              </div>
            )}
            {lookupError && (
              <p className="mt-2 text-sm text-red-600 flex items-start gap-1.5">
                <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {lookupError}
              </p>
            )}
          </div>

          <div className="float-label-group">
            <select value={duration} onChange={(e) => setDuration(e.target.value)} className="appearance-none">
              <option value="1">1 Hour</option>
              <option value="2">2 Hours</option>
              <option value="4">4 Hours</option>
              <option value="8">8 Hours</option>
              <option value="24">24 Hours</option>
            </select>
            <label>Time Limit</label>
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
            <label>Specific Reason / Medical Emergency Details</label>
          </div>
        </div>

        <div className="bg-bg-muted p-4 rounded-xl border border-border flex items-center justify-between text-sm">
          <div>
            <p className="text-text-muted text-xs font-bold uppercase tracking-wider mb-1">Authorized By</p>
            <p className="font-semibold text-text-primary flex items-center gap-2">
              <ShieldAlert size={14} className="text-accent-primary" /> {user?.name ?? 'Warden'}
            </p>
          </div>
          <p className="font-mono text-xs text-text-muted bg-white px-3 py-1.5 rounded-lg border border-border border-dashed">
            {user?.hostel || 'All hostels'}
          </p>
        </div>

        <button
          type="submit"
          disabled={!usn.trim() || !reason.trim() || isSubmitting}
          className="btn w-full h-14 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-lg rounded-xl shadow-lg shadow-red-600/20 group"
        >
          {isSubmitting ? <><Loader size={18} className="animate-spin mr-1" /> Issuing &amp; Auditing…</> : <><AlertTriangle size={20} className="mr-1 group-hover:scale-110 transition-transform" /> Issue Emergency Pass</>}
        </button>
      </form>
    </div>
  );
};

export default WardenEmergencyPage;
