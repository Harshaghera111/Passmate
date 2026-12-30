import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Clock, ShieldCheck, AlertTriangle, Home,
  ChevronRight, CheckCircle2, XCircle, Loader, Download,
  Sparkles, Zap, Activity, ArrowUpRight, Building2,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import {
  subscribeAllPasses, wardenApprove, wardenReject,
  exportPassesCSV, type GatePass, type CsvDateRange,
} from '../../services/passService';
import StatCard from '../../components/ui/StatCard';
import StatusPill from '../../components/ui/StatusPill';
import { reasonLabel } from '../../utils/passUtils';
import toast from 'react-hot-toast';

const WardenDashboard: React.FC = () => {
  const { user } = useAuthStore();
  const navigate  = useNavigate();

  const [passes,        setPasses]        = useState<GatePass[]>([]);
  const [isLoading,     setIsLoading]     = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [csvRange,      setCsvRange]      = useState<CsvDateRange>('today');

  useEffect(() => {
    const hostelId = user?.role === 'warden' ? (user?.hostel || undefined) : undefined;
    const unsub = subscribeAllPasses(
      (data) => {
        setPasses(data);
        setIsLoading(false);
      },
      hostelId,
      (err) => {
        setIsLoading(false);
        toast.error(err.message || 'Failed to load passes. Check your permissions and connection.');
      }
    );
    return unsub;
  }, [user?.hostel, user?.role]);

  const handleApprove = async (pass: GatePass) => {
    if (!user) return;
    if (pass.parentApproved !== true) {
      const parentState = pass.parentApproved === false ? 'declined by the parent' : 'still pending from the parent';
      const ok = window.confirm(
        `Parent approval is ${parentState} for ${pass.studentName ?? 'this student'}.\n\n` +
        'Approving now bypasses the parent step. Do you want to approve anyway?'
      );
      if (!ok) return;
    }
    setActionLoading(pass.id);
    try {
      await wardenApprove(pass.id, user.uid);
      toast.success(`Pass approved for ${pass.studentName ?? 'student'}!`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve pass');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (pass: GatePass) => {
    if (!user) return;
    setActionLoading(pass.id);
    try {
      await wardenReject(pass.id, user.uid);
      toast.success('Pass request rejected.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject pass');
    } finally {
      setActionLoading(null);
    }
  };

  const todayStart    = new Date(); todayStart.setHours(0, 0, 0, 0);
  const pendingPasses = passes.filter(p => ['pending', 'parent_approved'].includes(p.status));
  const activeOut     = passes.filter(p => p.status === 'active');
  const lateReturns   = passes.filter(p => p.isLate);
  const returnedToday = passes.filter(p => p.status === 'returned' && p.entryTime && p.entryTime >= todayStart);
  const recentActivity = passes.filter(p => ['returned', 'active'].includes(p.status)).slice(0, 6);

  const priorityQueue = pendingPasses.slice(0, 5);

  const handleExportCSV = () => {
    const date = format(new Date(), 'yyyy-MM-dd');
    exportPassesCSV(passes, `passmate_${user?.hostel ?? 'all'}_${csvRange}_${date}.csv`, csvRange);
    const label = { all: 'All', today: 'Today', '7days': 'Last 7 Days', month: 'This Month' }[csvRange];
    toast.success(`CSV exported (${label})!`);
  };

  return (
    <div className="space-y-6 page-enter">

      {/* ── Header ── */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-violet-700 shadow-sm">
              <Sparkles size={11} className="text-fuchsia-500" /> Warden Command Center
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-text-muted">
              <Building2 size={12} /> {user?.hostel ?? 'All Hostels'}
            </span>
          </div>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            Warden <span className="text-gradient">Dashboard</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">{format(new Date(), 'EEEE, do MMMM yyyy')} · Approvals, exits & returns in real time.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={csvRange}
            onChange={e => setCsvRange(e.target.value as CsvDateRange)}
            aria-label="CSV date range"
            className="h-10 border border-border/80 rounded-xl px-3 text-[13px] font-semibold text-text-secondary bg-white/85 backdrop-blur focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 transition-all"
          >
            <option value="today">Today</option>
            <option value="7days">Last 7 Days</option>
            <option value="month">This Month</option>
            <option value="all">All Time</option>
          </select>
          <button
            onClick={handleExportCSV}
            disabled={passes.length === 0}
            className="btn btn-secondary h-10 px-4 text-[13px] disabled:opacity-50"
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            onClick={() => navigate('/warden/emergency')}
            className="btn btn-danger h-10 px-4 text-[13px]"
          >
            <AlertTriangle size={16} /> Emergency Pass
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-32 rounded-[22px]" />)}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 skeleton h-80 rounded-[26px]" />
            <div className="skeleton h-80 rounded-[26px]" />
          </div>
        </div>
      ) : (
        <>
          {/* ── Stats Row ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Pending Approvals"
              value={pendingPasses.length}
              icon={<Clock size={20} />}
              color="amber"
              hint="Needs your review"
              onClick={() => navigate('/warden/requests')}
            />
            <StatCard label="Currently Outside" value={activeOut.length}    icon={<Home size={20} />}          color="blue"  hint="Students out now" />
            <StatCard label="Returned Today"    value={returnedToday.length} icon={<ShieldCheck size={20} />}  color="green" hint="Safe entries" />
            <StatCard label="Late Returns"      value={lateReturns.length}  icon={<AlertTriangle size={20} />} color="red"   hint="Flagged entries" />
          </div>

          <div className="grid grid-cols-1 min-[1420px]:grid-cols-[minmax(0,1fr)_310px] gap-6">

            {/* ── Priority Queue Table ── */}
            <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col">
              <div className="relative p-5 border-b border-border/70 flex justify-between items-center gap-3">
                <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />
                <h2 className="font-extrabold font-sora text-text-primary tracking-tight flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-70 animate-ping" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
                  </span>
                  Priority Action Queue
                  {pendingPasses.length > 0 && (
                    <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[11px] px-2.5 py-0.5 rounded-full font-extrabold shadow-sm">
                      {pendingPasses.length}
                    </span>
                  )}
                </h2>
                <button
                  onClick={() => navigate('/warden/requests')}
                  className="text-[11.5px] font-extrabold text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded-full transition-colors flex items-center gap-0.5"
                >
                  View All <ChevronRight size={13} />
                </button>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="data-table [&_th]:!px-3 [&_th]:!text-[10px] [&_td]:!px-3">
                  <thead>
                    <tr>
                      <th className="!cursor-default">Student</th>
                      <th className="!cursor-default">Reason</th>
                      <th className="!cursor-default">Out Time</th>
                      <th className="!cursor-default">Parent</th>
                      <th className="text-right !cursor-default">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityQueue.map(pass => {
                      const isActioning = actionLoading === pass.id;
                      const initials = (pass.studentName ?? 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                      return (
                        <tr key={pass.id} className="group">
                          <td>
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center text-[10.5px] font-extrabold flex-shrink-0 shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
                                {initials}
                              </span>
                              <div className="min-w-0">
                                <div className="font-extrabold text-text-primary text-[13px] truncate">{pass.studentName ?? '—'}</div>
                                <div className="text-[10.5px] text-text-muted font-mono whitespace-nowrap">{pass.usn ?? '—'} · {pass.room ?? '—'}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="max-w-[120px]">
                              <div className="font-bold text-text-primary text-[12.5px] truncate">{reasonLabel(pass.reason)}</div>
                              <div className="text-[11px] text-text-muted truncate" title={pass.reasonDetail}>{pass.reasonDetail}</div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="text-[12px] font-bold text-text-primary">{format(pass.outTime, 'MMM d')}</div>
                            <div className="text-[11px] font-semibold text-text-muted">{format(pass.outTime, 'h:mm a')}</div>
                          </td>
                          <td>
                            {pass.parentApproved === null  && <StatusPill status={'parent_pending'  as any} size="sm" pulse={false} />}
                            {pass.parentApproved === true  && <StatusPill status={'parent_approved' as any} size="sm" pulse={false} />}
                            {pass.parentApproved === false && <StatusPill status={'parent_rejected' as any} size="sm" pulse={false} />}
                          </td>
                          <td className="text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1.5">
                              <button
                                onClick={() => handleReject(pass)}
                                disabled={isActioning}
                                className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-bold text-rose-600 bg-rose-50/80 hover:bg-rose-100 border border-rose-200/60 transition-colors disabled:opacity-50"
                              >
                                {isActioning ? <Loader size={12} className="animate-spin" /> : <XCircle size={12} />}
                                Reject
                              </button>
                              <button
                                onClick={() => handleApprove(pass)}
                                disabled={isActioning}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-[0_10px_20px_-10px_rgba(16,185,129,0.8)] transition-all disabled:opacity-50"
                              >
                                {isActioning ? <Loader size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                                Approve
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {priorityQueue.length === 0 && (
                      <tr>
                        <td colSpan={5} className="!py-12 text-center">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center mx-auto mb-3 shadow-[0_12px_24px_-10px_rgba(16,185,129,0.8)]">
                            <ShieldCheck size={22} />
                          </div>
                          <p className="text-text-primary font-extrabold font-sora">All clear!</p>
                          <p className="text-text-muted text-xs font-semibold mt-1">No pending requests in your queue.</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ── Recent Activity Feed ── */}
            <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col">
              <div className="relative p-5 border-b border-border/70 flex items-center gap-2.5">
                <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
                  <Activity size={15} />
                </span>
                <h2 className="font-extrabold font-sora text-text-primary tracking-tight">Recent Gate Activity</h2>
              </div>
              <div className="p-5 flex-1 overflow-y-auto max-h-[420px]">
                {recentActivity.length === 0 ? (
                  <div className="text-center py-10">
                    <div className="w-12 h-12 rounded-2xl bg-bg-muted flex items-center justify-center mx-auto mb-3 text-text-muted">
                      <Zap size={20} />
                    </div>
                    <p className="text-sm text-text-muted font-medium">No recent gate activity.</p>
                  </div>
                ) : (
                  <div className="relative space-y-4">
                    {recentActivity.length > 1 && <div className="absolute left-[17px] top-3 bottom-3 w-[2px] bg-gradient-to-b from-brand-200 via-border to-transparent" />}
                    {recentActivity.map(pass => (
                      <div key={pass.id} className="relative flex gap-3.5 text-sm">
                        <div className={`relative z-10 w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ring-4 ring-white shadow-sm text-white ${
                          pass.status === 'returned' ? 'bg-gradient-to-br from-emerald-400 to-teal-500' : 'bg-gradient-to-br from-indigo-500 to-fuchsia-500'
                        }`}>
                          {pass.status === 'returned' ? <ShieldCheck size={15} /> : <ArrowUpRight size={15} />}
                        </div>
                        <div className="min-w-0 flex-1 pb-0.5">
                          <p className="text-text-primary text-[13px] leading-snug">
                            <span className="font-extrabold">{pass.studentName}</span>{' '}
                            <span className="text-text-secondary">{pass.status === 'returned' ? 'returned to campus' : 'exited campus'}</span>
                          </p>
                          <p className="text-[11px] text-text-muted mt-1 font-mono">
                            {format(pass.entryTime ?? pass.exitTime ?? pass.createdAt, 'MMM d · h:mm a')} · Room {pass.room ?? '—'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>
        </>
      )}
    </div>
  );
};

export default WardenDashboard;
