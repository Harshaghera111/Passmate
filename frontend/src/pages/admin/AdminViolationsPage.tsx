import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ShieldAlert, Mail, ShieldCheck, Loader2, RefreshCw, MessageCircle,
  ShieldOff, CheckCircle2, Sparkles, Building2,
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 flex-shrink-0">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-rose-700 shadow-sm mb-2.5">
            <Sparkles size={12} className="text-fuchsia-500" /> Conduct & Compliance
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            Violation <span className="text-gradient">Reports</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">Students with late returns, derived live from gate pass records.</p>
        </div>
        <button onClick={fetchViolations} className="btn btn-secondary h-10 px-4 text-[13px] gap-2">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col flex-1 min-h-0">
        <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-rose-400/70 to-transparent z-10" />

        {/* Controls */}
        <div className="p-4 border-b border-border/70 flex flex-col sm:flex-row justify-between gap-3 flex-shrink-0">
          <div className="flex gap-1.5 p-1 rounded-2xl bg-bg-muted/70 w-fit max-w-full overflow-x-auto hide-scrollbar">
            <button
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-extrabold whitespace-nowrap transition-all duration-200 inline-flex items-center gap-1.5 ${
                filter === 'all'
                  ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                  : 'text-text-secondary hover:bg-white hover:text-text-primary'
              }`}
            >
              All Violators
              <span className={`text-[10px] px-1.5 py-px rounded-full ${filter === 'all' ? 'bg-white/20 text-white' : 'bg-white text-text-muted'}`}>{violators.length}</span>
            </button>
            <button
              onClick={() => setFilter('severe')}
              className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-extrabold whitespace-nowrap transition-all duration-200 inline-flex items-center gap-1.5 ${
                filter === 'severe'
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-[0_8px_18px_-8px_rgba(244,63,94,0.8)]'
                  : 'text-text-secondary hover:bg-white hover:text-rose-600'
              }`}
            >
              <ShieldAlert size={14} />
              Severe 3+
              <span className={`text-[10px] px-1.5 py-px rounded-full ${filter === 'severe' ? 'bg-white/20 text-white' : 'bg-white text-text-muted'}`}>{violators.filter(v => v.violations >= 3).length}</span>
            </button>
          </div>
          <div className="relative">
            <Building2 size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            <select
              value={hostelFilter}
              onChange={(e) => setHostelFilter(e.target.value)}
              className="h-10 border border-border/80 rounded-xl pl-9 pr-8 text-[13px] font-semibold text-text-secondary bg-white/85 focus:outline-none focus:border-brand-400 focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all appearance-none min-w-[160px]"
            >
              <option value="all">All Hostels</option>
              {hostelOptions.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-4 sm:p-6">

          {loading && (
            <div className="space-y-4">
              {[1, 2, 3].map(i => <div key={i} className="skeleton h-36 rounded-[24px]" />)}
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_12px_24px_-10px_rgba(244,63,94,0.75)]">
                <AlertTriangle size={24} />
              </div>
              <p className="font-extrabold font-sora text-text-primary">Failed to load violations</p>
              <p className="text-sm text-text-muted max-w-sm">{error}</p>
              <button onClick={fetchViolations} className="btn btn-secondary h-10 px-4 text-sm mt-1">Try Again</button>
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
                  <div key={student.id} className={`relative overflow-hidden rounded-[24px] bg-white/90 backdrop-blur border p-5 sm:p-6 shadow-[0_16px_36px_-26px_rgba(76,29,149,0.35)] flex flex-col lg:flex-row gap-6 items-start lg:items-center justify-between transition-all hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-24px_rgba(76,29,149,0.4)] ${isSevere ? 'border-rose-200/80' : 'border-amber-200/80'}`}>
                    <div className={`absolute left-0 top-5 bottom-5 w-[3.5px] rounded-r-full bg-gradient-to-b ${isSevere ? 'from-rose-400 to-pink-600' : 'from-amber-400 to-orange-500'}`} />

                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      <span className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 text-white shadow-[0_12px_24px_-12px_rgba(244,63,94,0.6)] bg-gradient-to-br ${isSevere ? 'from-rose-400 to-pink-600' : 'from-amber-400 to-orange-500'}`}>
                        {isSevere ? <ShieldAlert size={20} /> : <AlertTriangle size={20} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold font-sora text-text-primary text-lg tracking-tight flex items-center gap-2 flex-wrap">
                          {student.name}
                          {isSevere && <span className="bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full text-[9.5px] uppercase font-extrabold tracking-[0.08em]">High Risk</span>}
                          {student.suspended && (
                            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full text-[9.5px] uppercase font-extrabold tracking-[0.08em]">
                              <ShieldOff size={10} /> Suspended
                            </span>
                          )}
                        </h3>
                        <p className="text-[12px] text-text-muted mt-1 font-mono font-semibold">
                          {student.usn} • {student.room} • {student.hostel}
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                          <div className={`rounded-2xl border px-3.5 py-2.5 ${isSevere ? 'bg-rose-50/70 border-rose-200/70' : 'bg-amber-50/70 border-amber-200/70'}`}>
                            <span className="text-text-muted uppercase text-[9.5px] tracking-[0.1em] font-extrabold block mb-0.5">Late Returns</span>
                            <span className={`font-extrabold font-sora text-[22px] leading-none tabular-nums ${isSevere ? 'text-rose-600' : 'text-amber-600'}`}>{student.violations}</span>
                          </div>
                          <div className="rounded-2xl bg-bg-muted/50 border border-border/70 px-3.5 py-2.5">
                            <span className="text-text-muted uppercase text-[9.5px] tracking-[0.1em] font-extrabold block mb-0.5">Total Passes</span>
                            <span className="font-extrabold font-sora text-[22px] leading-none text-text-primary tabular-nums">{student.totalPasses}</span>
                          </div>
                          <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/60 px-3.5 py-2.5">
                            <span className="text-text-muted uppercase text-[9.5px] tracking-[0.1em] font-extrabold block mb-0.5">On-Time Returns</span>
                            <span className="font-extrabold font-sora text-[22px] leading-none text-emerald-600 tabular-nums">{student.onTimeReturns}</span>
                          </div>
                          <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/60 px-3.5 py-2.5">
                            <span className="text-text-muted uppercase text-[9.5px] tracking-[0.1em] font-extrabold block mb-0.5">On-Time Rate</span>
                            <span className="font-extrabold font-sora text-[22px] leading-none text-emerald-600 tabular-nums">{onTimeRate}%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="w-full lg:w-auto flex flex-col gap-2 border-t lg:border-t-0 border-border/70 pt-4 lg:pt-0 flex-shrink-0">
                      <button
                        onClick={() => notifyParent(student)}
                        className="btn btn-secondary w-full lg:w-auto h-10 px-4 text-[13px] justify-center"
                      >
                        {student.parentEmail
                          ? <><Mail size={15} /> Email Parent</>
                          : student.parentPhone
                          ? <><MessageCircle size={15} /> WhatsApp Parent ({formatPhoneDisplay(student.parentPhone)})</>
                          : <><Mail size={15} /> Notify Parent (no contact)</>}
                      </button>
                      {student.suspended ? (
                        <button
                          onClick={() => toggleSuspend(student)}
                          disabled={busy}
                          className="btn btn-secondary w-full lg:w-auto h-10 px-4 text-[13px] justify-center !text-emerald-700 !border-emerald-200 hover:!bg-emerald-50 disabled:opacity-50"
                        >
                          {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                          Reactivate Student
                        </button>
                      ) : (
                        <button
                          onClick={() => toggleSuspend(student)}
                          disabled={busy}
                          className={`${isSevere ? 'btn btn-danger' : 'btn btn-danger-outline'} w-full lg:w-auto h-10 px-4 text-[13px] justify-center disabled:opacity-50`}
                        >
                          {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldOff size={15} />}
                          Suspend Pass Privilege
                        </button>
                      )}
                    </div>

                  </div>
                );
              })}

              {filteredViolators.length === 0 && (
                <div className="text-center py-14 px-6">
                  <div className="w-16 h-16 rounded-[22px] bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center mx-auto mb-4 shadow-[0_16px_32px_-12px_rgba(16,185,129,0.8)]">
                    <ShieldCheck size={30} />
                  </div>
                  <h3 className="font-extrabold font-sora text-text-primary text-lg tracking-tight">No violations found</h3>
                  <p className="text-sm text-text-secondary mt-1.5">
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
