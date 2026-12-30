import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Download, Search, Loader, AlertTriangle, RefreshCw, ScrollText, Sparkles, Filter } from 'lucide-react';
import RoleBadge from '../../components/ui/RoleBadge';
import { subscribeAuditLogs, type AuditLogRecord } from '../../services/userService';
import toast from 'react-hot-toast';

const ACTION_LABELS: Record<string, string> = {
  pass_created: 'Pass Created',
  warden_approved: 'Warden Approved',
  warden_rejected: 'Warden Rejected',
  parent_approved: 'Parent Approved',
  parent_rejected: 'Parent Rejected',
  exit_marked: 'Exit Marked',
  entry_marked: 'Entry Marked',
  emergency_pass_issued: 'Emergency Pass Issued',
  incident_reported: 'Incident Reported',
  student_suspended: 'Student Suspended',
  student_reactivated: 'Student Reactivated',
  user_invited: 'User Invited',
  user_invite_revoked: 'Invite Revoked',
  user_updated: 'User Updated',
  settings_updated: 'Settings Updated',
};

const ACTION_TONES: { match: RegExp; cls: string }[] = [
  { match: /approved|reactivated|created/i, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  { match: /rejected|suspended|incident|revoked/i, cls: 'bg-rose-50 text-rose-700 border-rose-200/80' },
  { match: /exit|entry/i, cls: 'bg-sky-50 text-sky-700 border-sky-200/80' },
  { match: /emergency/i, cls: 'bg-amber-50 text-amber-700 border-amber-200/80' },
  { match: /user|settings|updated|invited/i, cls: 'bg-violet-50 text-violet-700 border-violet-200/80' },
];

const ACTION_ICON_GRAD: { match: RegExp; grad: string }[] = [
  { match: /approved|reactivated|created/i, grad: 'from-emerald-400 to-teal-500' },
  { match: /rejected|suspended|incident|revoked/i, grad: 'from-rose-400 to-pink-600' },
  { match: /exit|entry/i, grad: 'from-sky-400 to-indigo-500' },
  { match: /emergency/i, grad: 'from-amber-400 to-orange-500' },
  { match: /user|settings|updated|invited/i, grad: 'from-violet-500 to-fuchsia-500' },
];

const actionTone = (action: string) => ACTION_TONES.find(t => t.match.test(action))?.cls ?? 'bg-bg-muted text-text-secondary border-border/70';
const actionGrad = (action: string) => ACTION_ICON_GRAD.find(t => t.match.test(action))?.grad ?? 'from-slate-400 to-slate-500';

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const AdminLogsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setIsLoading(true);
    setLoadError(null);
    const unsub = subscribeAuditLogs(
      (data) => {
        setLogs(data);
        setIsLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Failed to load activity logs.');
        setIsLoading(false);
      },
      250
    );
    return unsub;
  }, [reloadKey]);

  const actionOptions = useMemo(
    () => [...new Set(logs.map((l) => l.action).filter(Boolean))].sort(),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        (log.actorName || '').toLowerCase().includes(q) ||
        (log.actorId || '').toLowerCase().includes(q) ||
        (log.action || '').toLowerCase().includes(q) ||
        (log.passId || '').toLowerCase().includes(q) ||
        (log.hostelId || '').toLowerCase().includes(q) ||
        (log.actorRole || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter]);

  const exportCSV = () => {
    if (filteredLogs.length === 0) {
      toast.error('No logs to export.');
      return;
    }
    const header = ['Timestamp', 'Action', 'Actor', 'Actor Role', 'Target / Pass ID', 'Hostel', 'Details'];
    const rows = filteredLogs.map((log) => [
      log.timestamp ? format(log.timestamp, 'yyyy-MM-dd HH:mm:ss') : '',
      log.action || '',
      log.actorName || log.actorId || 'System',
      log.actorRole || '',
      log.passId || '',
      log.hostelId || '',
      log.meta ? JSON.stringify(log.meta) : '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `passmate_audit_logs_${format(new Date(), 'yyyy-MM-dd_HHmm')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredLogs.length} log entries`);
  };

  return (
    <div className="space-y-6 page-enter h-[calc(100vh-100px)] flex flex-col max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 flex-shrink-0">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
            <Sparkles size={12} className="text-fuchsia-500" /> Audit Trail
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            Audit <span className="text-gradient">Logs</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">
            Chronological record of all system events and actions · {logs.length} recent entries
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button className="btn btn-secondary h-10 px-4 text-[13px]" onClick={() => setReloadKey(k => k + 1)}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="btn btn-primary h-10 px-4 text-[13px]" onClick={exportCSV} disabled={filteredLogs.length === 0}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col flex-1 min-h-0">
        <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent z-10" />
        <div className="p-4 border-b border-border/70 flex flex-col sm:flex-row justify-between gap-3 flex-shrink-0">
          <div className="relative max-w-sm w-full">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search actor, action, pass ID, hostel..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 text-sm font-medium border border-border/80 rounded-xl bg-white/85 focus:border-brand-400 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
            />
          </div>
          <div className="relative">
            <Filter size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-10 border border-border/80 rounded-xl pl-9 pr-8 text-[13px] font-semibold text-text-secondary bg-white/85 focus:outline-none focus:border-brand-400 focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all appearance-none min-w-[170px]"
            >
              <option value="all">All Actions</option>
              {actionOptions.map((a) => (
                <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-auto relative">
           {isLoading && (
              <div className="absolute inset-0 bg-white/60 backdrop-blur-sm z-20 flex flex-col items-center justify-center gap-3">
                 <Loader className="animate-spin text-brand-600" size={28} />
                 <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-text-muted">Loading audit logs…</p>
              </div>
           )}
           {loadError && !isLoading ? (
             <div className="flex flex-col items-center justify-center py-20 gap-3 text-center px-6">
               <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_12px_24px_-10px_rgba(244,63,94,0.75)]">
                 <AlertTriangle size={24} />
               </div>
               <p className="font-extrabold font-sora text-text-primary">Could not load audit logs</p>
               <p className="text-sm text-text-muted max-w-sm">{loadError}</p>
               <button className="btn btn-secondary h-10 px-4 text-sm gap-2 mt-2" onClick={() => setReloadKey(k => k + 1)}>
                 <RefreshCw size={14} /> Retry
               </button>
             </div>
           ) : (
          <table className="data-table">
            <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
              <tr>
                <th className="!cursor-default">Timestamp</th>
                <th className="!cursor-default">Actor</th>
                <th className="!cursor-default">Role</th>
                <th className="!cursor-default">Action Taken</th>
                <th className="!cursor-default">Target / Pass ID</th>
                <th className="!cursor-default">Hostel</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap text-text-secondary font-mono text-[11.5px] font-semibold">
                    {log.timestamp ? format(log.timestamp, 'MMM d, yy • HH:mm:ss') : '—'}
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <span className={`w-8 h-8 rounded-xl bg-gradient-to-br ${actionGrad(log.action)} text-white flex items-center justify-center flex-shrink-0 shadow-[0_6px_12px_-6px_rgba(99,102,241,0.7)]`}>
                        <ScrollText size={13} />
                      </span>
                      <span className="font-extrabold text-text-primary text-[13px] truncate max-w-[160px]">
                        {log.actorName || log.actorId || 'System'}
                      </span>
                    </div>
                  </td>
                  <td><RoleBadge role={log.actorRole || 'system'} /></td>
                  <td>
                    <span className={`font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg inline-block border ${actionTone(log.action)}`} title={log.action}>
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                  </td>
                  <td className="font-mono text-text-secondary text-[11px] break-all max-w-[180px]">{log.passId || '—'}</td>
                  <td className="text-[11.5px] font-semibold text-text-muted">{log.hostelId || '—'}</td>
                </tr>
              ))}
              {!isLoading && !loadError && filteredLogs.length === 0 && (
                 <tr>
                    <td colSpan={6} className="text-center py-16 px-6">
                      <div className="w-12 h-12 rounded-2xl icon-orb mx-auto mb-3">
                        <ScrollText size={20} />
                      </div>
                      <p className="font-extrabold font-sora text-text-primary">
                        {logs.length === 0 ? 'No audit events recorded yet' : 'No logs match your search'}
                      </p>
                      <p className="text-sm text-text-muted mt-1.5 max-w-sm mx-auto">
                        {logs.length === 0
                          ? 'Actions like pass creation, approvals, gate scans and admin changes will appear here.'
                          : 'Try clearing your search or action filter.'}
                      </p>
                    </td>
                 </tr>
              )}
            </tbody>
          </table>
           )}
        </div>
      </div>
    </div>
  );
};

export default AdminLogsPage;
