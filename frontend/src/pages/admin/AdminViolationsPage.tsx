import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ShieldAlert, Mail, ShieldCheck, Loader2, RefreshCw, MessageCircle,
  ShieldOff, CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { fetchUsers, setUserSuspended, formatPhoneDisplay } from '../../services/userService';
import { listPasses, type GatePass } from '../../services/passService';

interface Violator {
  id: string;
  name: string;
  usn: string;
  room: string;
  hostel: string;
  mobile: string;
  parentPhone: string;
  parentEmail: string;
  violations: number; // late returns
  totalPasses: number;
  onTimeReturns: number;
  suspended: boolean;
}

const AdminViolationsPage: React.FC = () => {
  const { user: actor } = useAuthStore();
  const [filter, setFilter] = useState<'all' | 'severe'>('all');
  const [hostelFilter, setHostelFilter] = useState<string>('all');
  const [violators, setViolators] = useState<Violator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchViolations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [users, passes] = await Promise.all([
        fetchUsers({ role: 'student' }),
        listPasses(),
      ]);

      const passesByStudent = new Map<string, GatePass[]>();
      for (const p of passes) {
        if (!p.isLate) continue;
        const list = passesByStudent.get(p.studentId) ?? [];
        list.push(p);
        passesByStudent.set(p.studentId, list);
      }

      const allPassesByStudent = new Map<string, GatePass[]>();
      for (const p of passes) {
        const list = allPassesByStudent.get(p.studentId) ?? [];
        list.push(p);
        allPassesByStudent.set(p.studentId, list);
      }

      const list: Violator[] = users
        .map((u) => {
          const studentPasses = allPassesByStudent.get(u.uid) ?? [];
          const late = passesByStudent.get(u.uid)?.length ?? 0;
          const returned = studentPasses.filter((p) => p.status === 'returned');
          const onTime = returned.filter((p) => !p.isLate).length;
          return {
            id: u.uid,
            name: u.name || 'Unnamed student',
            usn: u.usn || '—',
            room: u.room || '—',
            hostel: u.hostel || '—',
            mobile: u.phone || '',
            parentPhone: u.parentPhone || '',
            parentEmail: u.parentEmail || '',
            violations: late,
            totalPasses: studentPasses.filter((p) => !['pending', 'rejected', 'parent_rejected'].includes(p.status)).length,
            onTimeReturns: onTime,
            suspended: !!u.suspended,
          };
        })
        .filter((v) => v.violations > 0);

      setViolators(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load violations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchViolations();
  }, [fetchViolations]);

  const hostelOptions = useMemo(
    () => [...new Set(violators.map((v) => v.hostel).filter((h) => h && h !== '—'))],
    [violators]
  );

  const filteredViolators = violators
    .filter(v => (filter === 'severe' ? v.violations >= 3 : true))
    .filter(v => (hostelFilter === 'all' ? true : v.hostel === hostelFilter))
    .sort((a, b) => b.violations - a.violations);

  const notifyParent = (v: Violator) => {
    const summary =
      `Dear Parent/Guardian, this is a notice from the hostel administration regarding ${v.name} (${v.usn}, ${v.hostel}). ` +
      `The student has recorded ${v.violations} late return${v.violations === 1 ? '' : 's'} after the approved gate pass return time. ` +
      `Please discuss this with your ward. — Hostel Administration (via PassMate)`;
    if (v.parentEmail) {
      const subject = `Late return notice for ${v.name} (${v.usn})`;
      window.location.href = `mailto:${encodeURIComponent(v.parentEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(summary)}`;
      return;
    }
    if (v.parentPhone) {
      const digits = v.parentPhone.replace(/\D/g, '').slice(-10);
      window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(summary)}`, '_blank', 'noopener,noreferrer');
      return;
    }
    toast.error(`${v.name} has no parent phone or email on file. Ask the student to update their profile.`);
  };

  const toggleSuspend = async (v: Violator) => {
    if (!actor) return;
    const next = !v.suspended;
    const ok = window.confirm(
      next
        ? `Suspend pass privileges for ${v.name}? They will be signed out and blocked from using PassMate until reactivated.`
        : `Reactivate pass privileges for ${v.name}?`
    );
    if (!ok) return;
    setBusyId(v.id);
    try {
      await setUserSuspended(v.id, next, { uid: actor.uid, name: actor.name }, {
        studentName: v.name,
        hostelId: v.hostel,
      });
      setViolators((prev) => prev.map((x) => (x.id === v.id ? { ...x, suspended: next } : x)));
      toast.success(next ? `${v.name} suspended.` : `${v.name} reactivated.`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update account.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 page-enter max-w-6xl mx-auto h-[calc(100vh-100px)] flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">Violation Reports</h1>
          <p className="text-text-muted mt-1 text-sm">Students with late returns, derived live from gate pass records.</p>
        </div>
        <button onClick={fetchViolations} className="btn btn-secondary text-sm gap-2">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-border shadow-sm flex flex-col flex-1 min-h-0">

        {/* Controls */}
        <div className="p-4 border-b border-border flex flex-col sm:flex-row justify-between gap-3 flex-shrink-0 bg-gray-50/50">
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-colors ${filter === 'all' ? 'bg-white text-text-primary shadow-sm border border-border' : 'text-text-secondary hover:text-text-primary border border-transparent'}`}
            >
              All Violators ({violators.length})
            </button>
            <button
              onClick={() => setFilter('severe')}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-colors flex items-center gap-2 ${filter === 'severe' ? 'bg-red-50 text-red-700 shadow-sm border border-red-200' : 'text-text-secondary hover:text-red-600 border border-transparent'}`}
            >
              <ShieldAlert size={14} className={filter === 'severe' ? 'text-red-500' : ''} />
              Severe 3+ ({violators.filter(v => v.violations >= 3).length})
            </button>
          </div>
          <select
            value={hostelFilter}
            onChange={(e) => setHostelFilter(e.target.value)}
            className="h-9 border border-border rounded-input px-3 text-sm text-text-secondary bg-white focus:outline-none focus:border-accent-primary"
          >
            <option value="all">All Hostels</option>
            {hostelOptions.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-bg-base/50">

          {loading && (
            <div className="flex items-center justify-center h-48 gap-3 text-text-muted">
              <Loader2 className="animate-spin" size={24} />
              <span className="font-medium">Loading violation reports...</span>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-red-600">
              <AlertTriangle size={32} />
              <p className="font-semibold">Failed to load violations</p>
              <p className="text-sm text-text-muted">{error}</p>
              <button onClick={fetchViolations} className="btn btn-secondary text-sm mt-2">Try Again</button>
            </div>
          )}

          {!loading && !error && (
            <div className="space-y-4">
              {filteredViolators.map(student => {
                const isSevere = student.violations >= 3;
                const busy = busyId === student.id;
                const onTimeRate = student.totalPasses > 0
                  ? Math.round((student.onTimeReturns / student.totalPasses) * 100)
                  : 0;
                return (
                  <div key={student.id} className={`bg-white rounded-xl p-5 sm:p-6 border shadow-sm flex flex-col md:flex-row gap-6 items-start md:items-center justify-between transition-colors ${isSevere ? 'border-red-200 shadow-red-500/5' : 'border-amber-200 shadow-amber-500/5'}`}>

                    <div className="flex items-start gap-4 flex-1">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 border-2 ${isSevere ? 'bg-red-50 text-red-600 border-red-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
                        {isSevere ? <ShieldAlert size={20} /> : <AlertTriangle size={20} />}
                      </div>
                      <div>
                        <h3 className="font-bold text-text-primary text-lg flex items-center gap-2 flex-wrap">
                          {student.name}
                          {isSevere && <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">High Risk</span>}
                          {student.suspended && (
                            <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">
                              <ShieldOff size={10} /> Suspended
                            </span>
                          )}
                        </h3>
                        <p className="text-sm text-text-muted mt-0.5 font-mono">
                          {student.usn} • {student.room} • {student.hostel}
                        </p>

                        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
                          <div>
                            <span className="text-text-muted uppercase text-[10px] font-bold block mb-0.5">Late Returns</span>
                            <span className={`font-bold text-lg ${isSevere ? 'text-red-600' : 'text-amber-600'}`}>{student.violations}</span>
                          </div>
                          <div>
                            <span className="text-text-muted uppercase text-[10px] font-bold block mb-0.5">Total Passes</span>
                            <span className="font-bold text-text-primary">{student.totalPasses}</span>
                          </div>
                          <div>
                            <span className="text-text-muted uppercase text-[10px] font-bold block mb-0.5">On-Time Returns</span>
                            <span className="font-bold text-emerald-600">{student.onTimeReturns}</span>
                          </div>
                          <div>
                            <span className="text-text-muted uppercase text-[10px] font-bold block mb-0.5">On-Time Rate</span>
                            <span className="font-bold text-emerald-600">{onTimeRate}%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="w-full md:w-auto flex flex-col gap-2 border-t md:border-t-0 border-border pt-4 md:pt-0">
                      <button
                        onClick={() => notifyParent(student)}
                        className="btn btn-secondary w-full md:w-auto text-sm justify-start md:justify-center"
                      >
                        {student.parentEmail
                          ? <><Mail size={16} /> Email Parent</>
                          : student.parentPhone
                          ? <><MessageCircle size={16} /> WhatsApp Parent ({formatPhoneDisplay(student.parentPhone)})</>
                          : <><Mail size={16} /> Notify Parent (no contact)</>}
                      </button>
                      {student.suspended ? (
                        <button
                          onClick={() => toggleSuspend(student)}
                          disabled={busy}
                          className="btn btn-secondary w-full md:w-auto text-sm justify-start md:justify-center text-emerald-700 disabled:opacity-50"
                        >
                          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                          Reactivate Student
                        </button>
                      ) : (
                        <button
                          onClick={() => toggleSuspend(student)}
                          disabled={busy}
                          className={`btn w-full md:w-auto text-sm justify-start md:justify-center disabled:opacity-50 ${isSevere ? 'bg-red-600 hover:bg-red-700 text-white border-transparent' : 'btn-danger-outline'}`}
                        >
                          {busy ? <Loader2 size={16} className="animate-spin" /> : <ShieldOff size={16} />}
                          Suspend Pass Privilege
                        </button>
                      )}
                    </div>

                  </div>
                );
              })}

              {filteredViolators.length === 0 && (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <ShieldCheck size={32} />
                  </div>
                  <h3 className="font-bold text-text-primary text-lg">No violations found</h3>
                  <p className="text-sm text-text-muted mt-1">
                    {violators.length === 0
                      ? 'No student has returned late so far. Great job!'
                      : 'There are no students matching your current filters.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default AdminViolationsPage;
