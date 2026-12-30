import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, Ticket, AlertTriangle, ShieldAlert, Download, Clock, RefreshCw, Loader,
  Activity, PieChart as PieIcon, BarChart3, TrendingUp, Sparkles, ArrowUpRight,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts';
import { format, startOfDay, subDays } from 'date-fns';
import StatCard from '../../components/ui/StatCard';
import StatusPill from '../../components/ui/StatusPill';
import { listPasses, type GatePass } from '../../services/passService';
import { fetchUsers, type UserRecord } from '../../services/userService';
import { reasonLabel } from '../../utils/passUtils';
import toast from 'react-hot-toast';

interface AnalyticsData {
  kpis: { totalStudents: number; passesToday: number; lateReturns: number; highViolations: number };
  statusBreakdown: { name: string; value: number; color: string }[];
  reasonBreakdown: { reason: string; count: number }[];
  dailyPassData: { date: string; total: number; approved: number; rejected: number }[];
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: any[]; label?: string }) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-2xl bg-ink-900/95 backdrop-blur-xl px-4 py-3 border border-white/15 shadow-[0_20px_40px_-16px_rgba(20,17,43,0.7)] text-xs min-w-[130px]">
        {label && <p className="font-extrabold font-sora text-white mb-2 text-[12px]">{label}</p>}
        <div className="space-y-1">
          {payload.map((entry: any, index: number) => (
            <p key={index} className="flex justify-between gap-4 font-semibold text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.payload?.color || '#818CF8' }} />
                {entry.name}
              </span>
              <span className="text-white font-extrabold tabular-nums">{entry.value}</span>
            </p>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Derived analytics computed entirely from Firestore data. */
function buildAnalytics(users: UserRecord[], passes: GatePass[]): AnalyticsData {
  const todayStart = startOfDay(new Date()).getTime();
  const students = users.filter((u) => u.role === 'student');

  const lateByStudent = new Map<string, number>();
  for (const p of passes) {
    if (p.isLate) lateByStudent.set(p.studentId, (lateByStudent.get(p.studentId) ?? 0) + 1);
  }
  const highViolations = students.filter((s) => (lateByStudent.get(s.uid) ?? 0) >= 3).length;

  const count = (pred: (p: GatePass) => boolean) => passes.filter(pred).length;

  const statusBreakdown = [
    { name: 'Active', value: count((p) => p.status === 'approved' || p.status === 'active'), color: '#6366F1' },
    { name: 'Returned', value: count((p) => p.status === 'returned'), color: '#10B981' },
    { name: 'Pending', value: count((p) => ['pending', 'parent_approved', 'parent_rejected'].includes(p.status)), color: '#F59E0B' },
    { name: 'Rejected', value: count((p) => p.status === 'rejected'), color: '#F43F5E' },
    { name: 'Expired', value: count((p) => p.status === 'expired'), color: '#94A3B8' },
  ].filter((s) => s.value > 0);

  const reasonCounts = new Map<string, number>();
  for (const p of passes) {
    const label = reasonLabel(p.reason);
    reasonCounts.set(label, (reasonCounts.get(label) ?? 0) + 1);
  }
  const reasonBreakdown = [...reasonCounts.entries()]
    .map(([reason, c]) => ({ reason, count: c }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const dailyPassData = Array.from({ length: 7 }, (_, i) => {
    const day = subDays(new Date(), 6 - i);
    const start = startOfDay(day).getTime();
    const end = start + 24 * 60 * 60 * 1000;
    const inDay = passes.filter((p) => {
      const t = p.createdAt.getTime();
      return t >= start && t < end;
    });
    return {
      date: format(day, 'MMM d'),
      total: inDay.length,
      approved: inDay.filter((p) => ['approved', 'active', 'returned'].includes(p.status)).length,
      rejected: inDay.filter((p) => ['rejected', 'parent_rejected'].includes(p.status)).length,
    };
  });

  return {
    kpis: {
      totalStudents: students.length,
      passesToday: passes.filter((p) => p.createdAt.getTime() >= todayStart).length,
      lateReturns: passes.filter((p) => p.isLate).length,
      highViolations,
    },
    statusBreakdown,
    reasonBreakdown,
    dailyPassData,
  };
}

const AdminDashboard: React.FC = () => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [liveStudents, setLiveStudents] = useState<GatePass[]>([]);
  const [allPasses, setAllPasses] = useState<GatePass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [users, passes] = await Promise.all([
        fetchUsers(),
        listPasses(),
      ]);
      setAllPasses(passes);
      setData(buildAnalytics(users, passes));
      setLiveStudents(passes.filter((p) => p.status === 'active'));
    } catch (err: any) {
      console.error('[AdminDashboard] load failed:', err);
      setLoadError(err?.message || 'Failed to load analytics.');
      toast.error('Failed to load dashboard data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportReport = () => {
    if (allPasses.length === 0) {
      toast.error('No pass data to export yet.');
      return;
    }
    const header = [
      'Pass ID', 'Student', 'USN', 'Room', 'Hostel', 'Reason', 'Details',
      'Status', 'Parent Approved', 'Out Time', 'Expected Return', 'Exit Time',
      'Entry Time', 'Late Return', 'Created At',
    ];
    const rows = allPasses.map((p) => [
      p.id, p.studentName ?? '', p.usn ?? '', p.room ?? '', p.hostel ?? '',
      reasonLabel(p.reason), p.reasonDetail ?? '', p.status,
      p.parentApproved === true ? 'Approved' : p.parentApproved === false ? 'Rejected' : 'Pending',
      p.outTime ? format(p.outTime, 'yyyy-MM-dd HH:mm') : '',
      p.expectedReturn ? format(p.expectedReturn, 'yyyy-MM-dd HH:mm') : '',
      p.exitTime ? format(p.exitTime, 'yyyy-MM-dd HH:mm') : '',
      p.entryTime ? format(p.entryTime, 'yyyy-MM-dd HH:mm') : '',
      p.isLate ? 'Yes' : 'No',
      p.createdAt ? format(p.createdAt, 'yyyy-MM-dd HH:mm') : '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `passmate_report_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${allPasses.length} passes to CSV`);
  };

  const kpis = useMemo(
    () => data?.kpis || { totalStudents: 0, passesToday: 0, lateReturns: 0, highViolations: 0 },
    [data]
  );
  const dailyPassData = data?.dailyPassData || [];
  const statusBreakdown = data?.statusBreakdown || [];
  const reasonBreakdown = data?.reasonBreakdown || [];

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-4 text-text-muted">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_18px_36px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <Activity size={26} className="text-white" />
        </div>
        <Loader className="animate-spin text-brand-600" size={22} />
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em]">Loading analytics…</p>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="max-w-md mx-auto mt-16 relative overflow-hidden rounded-[28px] bg-white/85 backdrop-blur-xl border border-border/80 p-8 text-center shadow-[0_30px_70px_-34px_rgba(76,29,149,0.45)]">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_14px_28px_-12px_rgba(244,63,94,0.8)] mb-4">
          <AlertTriangle size={26} />
        </div>
        <h2 className="font-extrabold font-sora text-text-primary text-lg tracking-tight">Could not load analytics</h2>
        <p className="text-sm text-text-secondary mt-1.5">{loadError}</p>
        <button onClick={loadData} className="btn btn-primary mt-5 h-10 px-5 text-sm gap-2">
          <RefreshCw size={15} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 page-enter max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
            <Sparkles size={12} className="text-fuchsia-500" /> Institution Analytics
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            System <span className="text-gradient">Analytics</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">Overview of institutional gate pass metrics (live from Firestore).</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button className="btn btn-secondary h-10 px-4 text-[13px]" onClick={loadData}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="btn btn-primary h-10 px-4 text-[13px]" onClick={handleExportReport}>
            <Download size={15} /> Export Report
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Students" value={kpis.totalStudents} icon={<Users size={20} />} color="blue" hint="Registered residents" />
        <StatCard label="Passes Today" value={kpis.passesToday} icon={<Ticket size={20} />} color="purple" hint="Submitted since midnight" />
        <StatCard label="Late Returns" value={kpis.lateReturns} icon={<AlertTriangle size={20} />} color="amber" hint="Flagged entries" />
        <StatCard label="High Violations (3+)" value={kpis.highViolations} icon={<ShieldAlert size={20} />} color="red" hint="3+ late returns" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">

        {/* Chart 1: Daily Requests (Line Chart) */}
        <div className="lg:col-span-2 relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 sm:p-6 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)]">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="font-extrabold font-sora text-text-primary tracking-tight flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
                <TrendingUp size={15} />
              </span>
              Daily Pass Requests
              <span className="hidden sm:inline text-[11px] font-bold text-text-muted bg-bg-muted/70 px-2 py-0.5 rounded-full">Last 7 days</span>
            </h2>
            <div className="hidden sm:flex items-center gap-3 text-[11px] font-bold text-text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#6366F1]" /> Total</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#10B981]" /> Approved</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#F43F5E]" /> Rejected</span>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyPassData} margin={{ top: 5, right: 20, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E3F6" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9691B0', fontWeight: 600}} dy={10} minTickGap={30} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9691B0', fontWeight: 600}} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#C7CBFF', strokeDasharray: '4 4' }} />
                <Line type="monotone" name="Total" dataKey="total" stroke="#6366F1" strokeWidth={3} dot={false} activeDot={{r: 6, strokeWidth: 2, stroke: '#fff'}} />
                <Line type="monotone" name="Approved" dataKey="approved" stroke="#10B981" strokeWidth={3} dot={false} activeDot={{r: 6, strokeWidth: 2, stroke: '#fff'}} />
                <Line type="monotone" name="Rejected" dataKey="rejected" stroke="#F43F5E" strokeWidth={3} dot={false} activeDot={{r: 6, strokeWidth: 2, stroke: '#fff'}} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Students Outside Panel */}
        <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 sm:p-6 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col max-h-[420px]">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-sky-400/80 to-transparent" />
          <h2 className="font-extrabold font-sora text-text-primary tracking-tight mb-4 flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-70 animate-ping" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sky-500" />
            </span>
            Live Students Outside
          </h2>
          <div className="flex-1 overflow-y-auto pr-1.5 space-y-3">
             {liveStudents.length === 0 ? (
               <div className="text-center pt-10">
                 <div className="w-12 h-12 rounded-2xl bg-bg-muted flex items-center justify-center mx-auto mb-3 text-text-muted">
                   <Users size={20} />
                 </div>
                 <p className="text-sm text-text-muted font-semibold">No students currently outside.</p>
               </div>
             ) : liveStudents.map(student => {
                const isLate = new Date() > student.expectedReturn;
                return (
                   <div key={student.id} className={`relative overflow-hidden p-3.5 rounded-2xl border flex flex-col gap-1 transition-colors ${isLate ? 'bg-rose-50/80 border-rose-200/70' : 'bg-bg-muted/50 border-border/70'}`}>
                      {isLate && <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-gradient-to-b from-rose-400 to-pink-600" />}
                      <div className="flex justify-between items-start gap-2">
                         <div className="flex flex-col gap-0.5 min-w-0">
                           <span className="font-extrabold text-sm text-text-primary truncate">{student.studentName}</span>
                           <span className="text-[11px] font-mono text-text-secondary">{student.usn}</span>
                         </div>
                         <StatusPill status={student.parentApproved ? 'parent_approved' : 'parent_pending'} size="sm" pulse={false} />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-text-muted mt-1">
                         <Clock size={12} /> Out since: {student.exitTime ? format(student.exitTime, 'h:mm a') : format(student.outTime, 'h:mm a')}
                      </div>
                      {isLate && (
                         <div className="text-[11.5px] font-extrabold text-rose-600 mt-1 flex items-center gap-1">
                            <AlertTriangle size={12} /> LATE · Expected back {format(student.expectedReturn, 'MMM d, h:mm a')}
                         </div>
                      )}
                   </div>
                );
             })}
          </div>
          <div className="pt-4 mt-3 border-t border-border/70 flex justify-between items-center">
             <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-text-muted">Total Outside</span>
             <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-sky-400 to-indigo-500 text-white px-3 py-1 rounded-full text-xs font-extrabold shadow-[0_8px_16px_-8px_rgba(56,189,248,0.8)]">
               <ArrowUpRight size={12} /> {liveStudents.length}
             </span>
          </div>
        </div>

        {/* Chart 2: Status Breakdown (Donut Chart) */}
        <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 sm:p-6 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col justify-between">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-fuchsia-400/70 to-transparent" />
          <h2 className="font-extrabold font-sora text-text-primary tracking-tight mb-4 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-fuchsia-500 to-rose-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(236,72,153,0.8)]">
              <PieIcon size={15} />
            </span>
            Current System State
          </h2>
          {statusBreakdown.length === 0 ? (
            <p className="text-sm text-text-muted text-center py-16">No passes recorded yet.</p>
          ) : (
            <>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={90}
                      paddingAngle={5}
                      cornerRadius={6}
                      dataKey="value"
                      stroke="none"
                    >
                      {statusBreakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color || '#9BA3B2'} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2.5 mt-4">
                {statusBreakdown.map((item, i) => (
                  <div key={i} className="flex items-center gap-2.5 rounded-xl bg-bg-muted/50 border border-border/60 px-3 py-2">
                    <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{backgroundColor: item.color}} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-extrabold text-text-muted uppercase tracking-[0.1em] truncate">{item.name}</p>
                      <p className="font-extrabold font-sora text-text-primary text-[15px] leading-none mt-0.5 tabular-nums">{item.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Chart 3: Reasons (Bar Chart) */}
        <div className="lg:col-span-2 relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 p-5 sm:p-6 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)]">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-violet-400/70 to-transparent" />
          <h2 className="font-extrabold font-sora text-text-primary tracking-tight mb-4 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(139,92,246,0.8)]">
              <BarChart3 size={15} />
            </span>
            Top Pass Reasons
          </h2>
          {reasonBreakdown.length === 0 ? (
            <p className="text-sm text-text-muted text-center py-16">No pass reasons to show yet.</p>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reasonBreakdown} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="barAurora" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#6366F1" />
                      <stop offset="55%" stopColor="#8B5CF6" />
                      <stop offset="100%" stopColor="#EC4899" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E7E3F6" />
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis dataKey="reason" type="category" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#5B5773', fontWeight: 700}} width={110} />
                  <Tooltip cursor={{fill: 'rgba(99,102,241,0.06)'}} content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Total Passes" fill="url(#barAurora)" radius={[0, 8, 8, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default AdminDashboard;
