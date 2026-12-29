import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Download, Search, Loader, AlertTriangle, RefreshCw } from 'lucide-react';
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">Audit Logs</h1>
          <p className="text-text-muted mt-1 text-sm">
            Chronological record of all system events and actions · {logs.length} recent entries
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary shadow-sm bg-white" onClick={() => setReloadKey(k => k + 1)}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="btn btn-primary shadow-sm" onClick={exportCSV} disabled={filteredLogs.length === 0}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-border shadow-sm flex flex-col flex-1 min-h-0">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row justify-between gap-4 flex-shrink-0 bg-gray-50/50">
          <div className="relative max-w-sm w-full">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search actor, action, pass ID, hostel..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-input bg-white focus:border-accent-primary outline-none"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-9 border border-border rounded-input px-3 text-sm text-text-secondary bg-white focus:outline-none focus:border-accent-primary"
          >
            <option value="all">All Actions</option>
            {actionOptions.map((a) => (
              <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-auto relative">
           {isLoading && (
              <div className="absolute inset-0 bg-white/70 backdrop-blur-sm z-20 flex items-center justify-center">
                 <Loader className="animate-spin text-accent-primary" size={32} />
              </div>
           )}
           {loadError && !isLoading ? (
             <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
               <AlertTriangle size={32} className="text-red-500" />
               <p className="font-semibold text-text-primary">Could not load audit logs</p>
               <p className="text-sm text-text-muted max-w-sm">{loadError}</p>
               <button className="btn btn-secondary text-sm gap-2" onClick={() => setReloadKey(k => k + 1)}>
                 <RefreshCw size={14} /> Retry
               </button>
             </div>
           ) : (
          <table className="data-table">
            <thead className="sticky top-0 bg-bg-muted z-10">
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Action Taken</th>
                <th>Target / Pass ID</th>
                <th>Hostel</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => (
                <tr key={log.id} className="hover:bg-bg-muted transition-colors text-sm">
                  <td className="whitespace-nowrap text-text-primary font-medium">
                    {log.timestamp ? format(log.timestamp, 'MMM d, yy • HH:mm:ss') : '—'}
                  </td>
                  <td className="font-semibold text-text-primary">
                    {log.actorName || log.actorId || 'System'}
                  </td>
                  <td><RoleBadge role={log.actorRole || 'system'} /></td>
                  <td>
                    <span className="font-mono text-xs font-semibold text-accent-primary bg-blue-50/50 px-2 py-1 rounded inline-block mt-1.5 border border-blue-100" title={log.action}>
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                  </td>
                  <td className="font-mono text-text-secondary text-xs break-all">{log.passId || '—'}</td>
                  <td className="text-xs text-text-muted">{log.hostelId || '—'}</td>
                </tr>
              ))}
              {!isLoading && !loadError && filteredLogs.length === 0 && (
                 <tr>
                    <td colSpan={6} className="text-center py-12">
                      <p className="font-semibold text-text-primary">
                        {logs.length === 0 ? 'No audit events recorded yet' : 'No logs match your search'}
                      </p>
                      <p className="text-sm text-text-muted mt-1">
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
