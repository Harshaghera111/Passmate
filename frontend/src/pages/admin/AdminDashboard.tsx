import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, Ticket, AlertTriangle, ShieldAlert, Download, Clock, RefreshCw, Loader,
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
      <div className="bg-white p-3 border border-border shadow-xl rounded-lg text-sm">
        <p className="font-bold text-text-primary mb-2">{label}</p>
        {payload.map((entry: any, index: number) => (
           <p key={index} className="flex justify-between gap-4 font-medium" style={{color: entry.color}}>
             <span>{entry.name}:</span>
             <span>{entry.value}</span>
           </p>
        ))}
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
    { name: 'Active', value: count((p) => p.status === 'approved' || p.status === 'active'), color: '#2F6FED' },
    { name: 'Returned', value: count((p) => p.status === 'returned'), color: '#10B981' },
    { name: 'Pending', value: count((p) => ['pending', 'parent_approved', 'parent_rejected'].includes(p.status)), color: '#F59E0B' },
    { name: 'Rejected', value: count((p) => p.status === 'rejected'), color: '#EF4444' },
    { name: 'Expired', value: count((p) => p.status === 'expired'), color: '#9BA3B2' },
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
      <div className="p-16 flex flex-col items-center justify-center gap-3 text-text-muted">
        <Loader className="animate-spin text-accent-primary" size={32} />
        <p className="text-sm font-medium">Loading analytics…</p>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="max-w-md mx-auto mt-16 bg-white border border-border rounded-2xl p-8 text-center shadow-sm">
        <AlertTriangle size={36} className="text-red-500 mx-auto mb-3" />
        <h2 className="font-bold text-text-primary text-lg">Could not load analytics</h2>
        <p className="text-sm text-text-muted mt-1">{loadError}</p>
        <button onClick={loadData} className="btn btn-primary mt-5 h-10 px-5 text-sm gap-2">
          <RefreshCw size={15} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 page-enter max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">System Analytics</h1>
          <p className="text-text-muted mt-1 text-sm">Overview of institutional gate pass metrics (live from Firestore).</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary shadow-sm bg-white" onClick={loadData}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="btn btn-primary shadow-sm" onClick={handleExportReport}>
            <Download size={16} /> Export Report
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Students" value={kpis.totalStudents} icon={<Users size={20} />} color="blue" />
        <StatCard label="Passes Today" value={kpis.passesToday} icon={<Ticket size={20} />} color="purple" />
        <StatCard label="Late Returns" value={kpis.lateReturns} icon={<AlertTriangle size={20} />} color="amber" />
        <StatCard label="High Violations (3+)" value={kpis.highViolations} icon={<ShieldAlert size={20} />} color="red" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Chart 1: Daily Requests (Line Chart) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border p-5 shadow-sm">
          <h2 className="font-bold text-text-primary font-sora mb-4">Daily Pass Requests (Last 7 Days)</h2>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyPassData} margin={{ top: 5, right: 20, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E5EC" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9BA3B2'}} dy={10} minTickGap={30} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9BA3B2'}} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" name="Total" dataKey="total" stroke="#2F6FED" strokeWidth={3} dot={false} activeDot={{r: 6}} />
                <Line type="monotone" name="Approved" dataKey="approved" stroke="#10B981" strokeWidth={3} dot={false} activeDot={{r: 6}} />
                <Line type="monotone" name="Rejected" dataKey="rejected" stroke="#EF4444" strokeWidth={3} dot={false} activeDot={{r: 6}} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Students Outside Panel */}
        <div className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col max-h-[380px]">
          <h2 className="font-bold text-text-primary font-sora mb-4 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" /> Live Students Outside
          </h2>
          <div className="flex-1 overflow-y-auto pr-2 space-y-3">
             {liveStudents.length === 0 ? (
               <p className="text-sm text-text-muted text-center pt-8">No students currently outside.</p>
             ) : liveStudents.map(student => {
                const isLate = new Date() > student.expectedReturn;
                return (
                   <div key={student.id} className={`p-3 rounded-xl border flex flex-col gap-1 transition-colors ${isLate ? 'bg-red-50 border-red-100' : 'bg-gray-50 border-gray-100'}`}>
                      <div className="flex justify-between items-start">
                         <div className="flex flex-col gap-0.5">
                           <span className="font-bold text-sm text-text-primary">{student.studentName}</span>
                           <span className="text-xs font-mono text-text-secondary">{student.usn}</span>
                         </div>
                         <StatusPill status={student.parentApproved ? 'parent_approved' : 'parent_pending'} size="sm" pulse={false} />
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-text-muted mt-1">
                         <Clock size={12} /> Out since: {student.exitTime ? format(student.exitTime, 'h:mm a') : format(student.outTime, 'h:mm a')}
                      </div>
                      {isLate && (
                         <div className="text-xs font-bold text-red-600 mt-1 flex items-center gap-1">
                            <AlertTriangle size={12} /> LATE - Expected back: {format(student.expectedReturn, 'MMM d, h:mm a')}
                         </div>
                      )}
                   </div>
                );
             })}
          </div>
          <div className="pt-4 mt-2 border-t border-border flex justify-between items-center">
             <span className="text-xs font-semibold text-text-muted">Total Outside</span>
             <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-bold">{liveStudents.length}</span>
          </div>
        </div>

        {/* Chart 2: Status Breakdown (Donut Chart) */}
        <div className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col justify-between">
          <h2 className="font-bold text-text-primary font-sora mb-4">Current System State</h2>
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
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={5}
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
              <div className="grid grid-cols-2 gap-3 mt-4">
                {statusBreakdown.map((item, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{backgroundColor: item.color}} />
                    <div className="flex-1">
                      <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider">{item.name}</p>
                      <p className="font-semibold text-text-primary text-sm">{item.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Chart 3: Reasons (Bar Chart) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border p-5 shadow-sm">
          <h2 className="font-bold text-text-primary font-sora mb-4">Top Pass Reasons</h2>
          {reasonBreakdown.length === 0 ? (
            <p className="text-sm text-text-muted text-center py-16">No pass reasons to show yet.</p>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reasonBreakdown} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E5EC" />
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis dataKey="reason" type="category" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#5A6173'}} width={110} />
                  <Tooltip cursor={{fill: '#F7F8FA'}} content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Total Passes" fill="#2F6FED" radius={[0, 4, 4, 0]} barSize={24} />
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
