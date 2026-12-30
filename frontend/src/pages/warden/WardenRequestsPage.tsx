import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Search, Filter, ShieldCheck, X, Loader, CheckCircle2, XCircle, Download,
  Sparkles, FileText, Clock, MessageSquare, Ticket,
} from 'lucide-react';
import { subscribeAllPasses, wardenApprove, wardenReject, exportPassesCSV, type GatePass, type CsvDateRange } from '../../services/passService';
import { useAuthStore } from '../../store/authStore';
import StatusPill from '../../components/ui/StatusPill';
import SidePanel from '../../components/ui/SidePanel';
import { reasonLabel } from '../../utils/passUtils';
import toast from 'react-hot-toast';

type TabType = 'pending' | 'approved' | 'rejected' | 'all';

const STATUS_PILL_MAP: Record<string, any> = {
  pending: 'pending',
  parent_approved: 'pending',
  parent_rejected: 'rejected',
  approved: 'approved',
  rejected: 'rejected',
  active: 'active',
  returned: 'returned',
  expired: 'expired',
};

const AVATAR_GRADS = [
  'from-sky-400 to-indigo-500',
  'from-violet-500 to-fuchsia-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500',
  'from-rose-400 to-pink-600',
];

const TABS: { key: TabType; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

const WardenRequestsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [tab, setTab] = useState<TabType>(initialQuery ? 'all' : 'pending');
  const [search, setSearch] = useState(initialQuery);
  const [selectedPass, setSelectedPass] = useState<GatePass | null>(null);
  const [passes, setPasses] = useState<GatePass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [note, setNote] = useState('');
  const [csvRange, setCsvRange] = useState<CsvDateRange>('today');

  useEffect(() => {
    const hostelId = user?.role === 'warden' ? (user?.hostel || undefined) : undefined;
    setIsLoading(true);
    const unsub = subscribeAllPasses(
      data => {
        setPasses(data);
        setIsLoading(false);
      },
      hostelId,
      (err) => {
        setIsLoading(false);
        toast.error(err.message || 'Failed to load pass requests. Check your permissions and connection.');
      }
    );
    return unsub;
  }, [user?.hostel, user?.role]);

  const handleApprove = async () => {
    if (!selectedPass || !user) return;
    if (selectedPass.parentApproved !== true) {
      const parentState = selectedPass.parentApproved === false ? 'declined by the parent' : 'still pending from the parent';
      const ok = window.confirm(
        `Parent approval is ${parentState} for ${selectedPass.studentName ?? 'this student'}.\n\n` +
        'Approving now bypasses the parent step. Do you want to approve anyway?'
      );
      if (!ok) return;
    }
    setActionLoading(true);
    try {
      await wardenApprove(selectedPass.id, user.uid, note);
      toast.success('Pass approved successfully!');
      setSelectedPass(null);
      setNote('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve pass');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedPass || !user) return;
    setActionLoading(true);
    try {
      await wardenReject(selectedPass.id, user.uid, note);
      toast.success('Pass request rejected.');
      setSelectedPass(null);
      setNote('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject pass');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredPasses = passes.filter(p => {
    if (tab === 'pending'  && !['pending', 'parent_approved'].includes(p.status)) return false;
    if (tab === 'approved' && !['approved', 'active', 'returned'].includes(p.status)) return false;
    if (tab === 'rejected' && !['rejected', 'parent_rejected'].includes(p.status)) return false;
    const q = search.toLowerCase();
    if (q && !(p.studentName || '').toLowerCase().includes(q) && !(p.usn || '').toLowerCase().includes(q)) return false;
    return true;
  });

  const pendingCount = passes.filter(p => ['pending', 'parent_approved'].includes(p.status)).length;
  const countForTab = (t: TabType) => {
    if (t === 'pending') return pendingCount;
    if (t === 'approved') return passes.filter(p => ['approved', 'active', 'returned'].includes(p.status)).length;
    if (t === 'rejected') return passes.filter(p => ['rejected', 'parent_rejected'].includes(p.status)).length;
    return passes.length;
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-violet-700 shadow-sm mb-2.5">
            <Sparkles size={11} className="text-fuchsia-500" /> Approval Queue
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            Gate Pass <span className="text-gradient">Requests</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">Real-time updates · {passes.length} total passes · {pendingCount} awaiting action</p>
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
            onClick={() => {
              exportPassesCSV(filteredPasses, `passes_${tab}_${csvRange}_${format(new Date(), 'yyyy-MM-dd')}.csv`, csvRange);
              const label = { all: 'All', today: 'Today', '7days': 'Last 7 Days', month: 'This Month' }[csvRange];
              toast.success(`CSV exported (${label})!`);
            }}
            disabled={filteredPasses.length === 0}
            className="btn btn-secondary h-10 px-4 text-[13px] disabled:opacity-50"
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col">
        {/* Filters */}
        <div className="relative p-4 sm:p-5 border-b border-border/70 flex flex-col lg:flex-row justify-between gap-4 flex-shrink-0">
          <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
          <div className="flex gap-1.5 p-1 rounded-2xl bg-bg-muted/70 w-fit max-w-full overflow-x-auto hide-scrollbar">
            {TABS.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-extrabold capitalize transition-all duration-200 inline-flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.key
                    ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                    : 'text-text-secondary hover:bg-white hover:text-text-primary'
                }`}
              >
                {t.label}
                <span className={`text-[10px] px-1.5 py-px rounded-full ${tab === t.key ? 'bg-white/20 text-white' : 'bg-white text-text-muted'}`}>
                  {countForTab(t.key)}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full lg:max-w-xs">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text" placeholder="Search USN or name..."
              value={search} onChange={e => setSearch(e.target.value)}
              aria-label="Search requests"
              className="w-full h-10 pl-10 pr-9 text-sm font-medium border border-border/80 rounded-xl bg-white/85 focus:border-brand-400 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto relative max-h-[calc(100vh-290px)] min-h-[300px]">
          {isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-14 rounded-2xl" />)}
            </div>
          ) : filteredPasses.length === 0 ? (
            <div className="text-center py-16 px-6">
              <div className="w-14 h-14 rounded-2xl bg-bg-muted text-text-muted flex items-center justify-center mx-auto mb-4">
                <Filter size={24} />
              </div>
              <h3 className="font-extrabold font-sora text-text-primary tracking-tight">No requests found</h3>
              <p className="text-sm text-text-muted mt-1">Try adjusting your search or filter tabs.</p>
            </div>
          ) : (
            <table className="data-table">
              <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
                <tr>
                  <th className="!cursor-default">Student</th>
                  <th className="!cursor-default">Reason</th>
                  <th className="!cursor-default">Out Time</th>
                  <th className="!cursor-default">Parent</th>
                  <th className="!cursor-default">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPasses.map((pass, idx) => {
                  const grad = AVATAR_GRADS[idx % AVATAR_GRADS.length];
                  const initials = (pass.studentName ?? 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  return (
                    <tr key={pass.id} onClick={() => setSelectedPass(pass)} className="cursor-pointer">
                      <td>
                        <div className="flex items-center gap-3">
                          <span className={`w-9 h-9 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center text-[11px] font-extrabold flex-shrink-0 shadow-[0_8px_16px_-8px_rgba(99,102,241,0.7)]`}>
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <div className="font-extrabold text-text-primary text-[13.5px] truncate">{pass.studentName ?? '—'}</div>
                            <div className="text-[11px] text-text-muted font-mono">{pass.usn ?? '—'} · {pass.room ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[220px]">
                        <div className="text-[13px] text-text-primary font-bold truncate">{reasonLabel(pass.reason)}</div>
                        <div className="text-[11.5px] text-text-muted truncate" title={pass.reasonDetail}>{pass.reasonDetail}</div>
                      </td>
                      <td className="text-[12.5px] font-semibold text-text-secondary whitespace-nowrap">{format(pass.outTime, 'MMM d, h:mm a')}</td>
                      <td>
                        {pass.parentApproved === null && <StatusPill status={'parent_pending' as any} size="sm" pulse={false} />}
                        {pass.parentApproved === true  && <StatusPill status={'parent_approved' as any} size="sm" pulse={false} />}
                        {pass.parentApproved === false && <StatusPill status={'parent_rejected' as any} size="sm" pulse={false} />}
                      </td>
                      <td><StatusPill status={STATUS_PILL_MAP[pass.status] ?? 'pending'} size="sm" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Detail Panel */}
      <SidePanel open={!!selectedPass} onClose={() => { setSelectedPass(null); setNote(''); }} title="Pass Details" width="w-[520px]">
        {selectedPass && (
          <div className="p-6 flex flex-col min-h-full">
            {/* Student identity card */}
            <div className="relative overflow-hidden rounded-[22px] bg-gradient-ink text-white p-5 mb-6 shadow-[0_20px_40px_-24px_rgba(20,17,43,0.75)]">
              <div className="pointer-events-none absolute -top-14 -right-10 h-40 w-40 rounded-full bg-fuchsia-500/45 blur-[50px]" />
              <div className="pointer-events-none absolute -bottom-14 -left-10 h-40 w-40 rounded-full bg-indigo-500/45 blur-[50px]" />
              <div className="relative flex items-center gap-4">
                <div className="w-14 h-14 bg-gradient-to-br from-sky-400 to-indigo-500 text-white rounded-2xl flex items-center justify-center font-extrabold text-xl font-sora shadow-lg ring-2 ring-white/25 flex-shrink-0">
                  {selectedPass.studentName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? 'S'}
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-extrabold font-sora tracking-tight leading-tight truncate">{selectedPass.studentName}</h2>
                  <div className="text-[11.5px] text-indigo-100/70 mt-1 font-mono truncate">
                    {selectedPass.usn} · Room {selectedPass.room} · {selectedPass.hostel}
                  </div>
                </div>
              </div>
              <div className="relative mt-4 flex items-center gap-2 flex-wrap">
                <StatusPill status={STATUS_PILL_MAP[selectedPass.status] ?? 'pending'} size="sm" />
                {selectedPass.exitTime && (
                  <span className="text-[10.5px] font-bold bg-white/10 border border-white/15 rounded-full px-2.5 py-1 text-indigo-100">
                    Exited {format(selectedPass.exitTime, 'MMM d, h:mm a')}
                  </span>
                )}
                {selectedPass.entryTime && (
                  <span className="text-[10.5px] font-bold bg-white/10 border border-white/15 rounded-full px-2.5 py-1 text-indigo-100">
                    Returned {format(selectedPass.entryTime, 'MMM d, h:mm a')}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-5 flex-1">
              {/* Request details */}
              <div>
                <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-2.5 flex items-center gap-1.5">
                  <Ticket size={12} /> Request Details
                </h3>
                <div className="rounded-2xl bg-white border border-border/80 divide-y divide-border/60">
                  {[
                    { icon: <FileText size={14} />, label: 'Pass ID', value: <span className="font-mono text-[12px]">{selectedPass.id}</span> },
                    { icon: <FileText size={14} />, label: 'Reason', value: <span className="font-bold">{reasonLabel(selectedPass.reason)}</span> },
                    { icon: <FileText size={14} />, label: 'Details', value: <span className="font-semibold text-text-primary">{selectedPass.reasonDetail || '—'}</span> },
                    { icon: <Clock size={14} />, label: 'Out Time', value: <span className="font-bold">{format(selectedPass.outTime, 'MMM d, yyyy · h:mm a')}</span> },
                    { icon: <Clock size={14} />, label: 'Return By', value: <span className="font-bold">{format(selectedPass.expectedReturn, 'MMM d, yyyy · h:mm a')}</span> },
                  ].map((row) => (
                    <div key={row.label} className="flex items-start justify-between gap-4 px-4 py-3 text-[13px]">
                      <span className="text-text-muted font-semibold flex items-center gap-1.5 flex-shrink-0">
                        {row.icon} {row.label}
                      </span>
                      <span className="text-right text-text-secondary min-w-0 break-words">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Parent approval */}
              <div>
                <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-text-muted mb-2.5 flex items-center gap-1.5">
                  <ShieldCheck size={12} /> Parent Approval
                </h3>
                <div className={`rounded-2xl p-4 border flex items-center gap-3 ${
                  selectedPass.parentApproved === true
                    ? 'bg-emerald-50/80 border-emerald-200/80'
                    : selectedPass.parentApproved === false
                    ? 'bg-rose-50/80 border-rose-200/80'
                    : 'bg-amber-50/80 border-amber-200/80'
                }`}>
                  <span className={`w-9 h-9 rounded-xl text-white flex items-center justify-center flex-shrink-0 shadow-sm ${
                    selectedPass.parentApproved === true ? 'bg-gradient-to-br from-emerald-400 to-teal-500'
                    : selectedPass.parentApproved === false ? 'bg-gradient-to-br from-rose-400 to-pink-600'
                    : 'bg-gradient-to-br from-amber-400 to-orange-500'
                  }`}>
                    {selectedPass.parentApproved === true ? <CheckCircle2 size={17} /> : selectedPass.parentApproved === false ? <XCircle size={17} /> : <Clock size={17} />}
                  </span>
                  <div>
                    <p className={`text-[13px] font-extrabold ${
                      selectedPass.parentApproved === true ? 'text-emerald-800'
                      : selectedPass.parentApproved === false ? 'text-rose-800'
                      : 'text-amber-800'
                    }`}>
                      {selectedPass.parentApproved === true ? 'Approved by Parent'
                        : selectedPass.parentApproved === false ? 'Rejected by Parent'
                        : 'Pending parent response'}
                    </p>
                    {selectedPass.parentApprovedAt && (
                      <p className="text-[11px] font-semibold opacity-70 mt-0.5 text-text-secondary">
                        {format(selectedPass.parentApprovedAt, 'MMM d, h:mm a')}
                      </p>
                    )}
                  </div>
                </div>
                {selectedPass.parentNote && (
                  <div className="mt-2.5 rounded-xl bg-bg-muted/70 border border-border/70 px-3.5 py-2.5 flex items-start gap-2 text-xs text-text-secondary italic">
                    <MessageSquare size={13} className="mt-0.5 flex-shrink-0 not-italic" />
                    “{selectedPass.parentNote}”
                  </div>
                )}
              </div>
            </div>

            {selectedPass.parentApproved !== true && ['pending', 'parent_approved'].includes(selectedPass.status) && (
              <div className="mt-5 rounded-2xl bg-amber-50/90 border border-amber-200/80 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5 leading-relaxed">
                <ShieldCheck size={15} className="mt-0.5 flex-shrink-0 text-amber-600" />
                Parent approval is still pending for this request. Approving now will bypass the parent step and ask you to confirm.
              </div>
            )}

            {selectedPass.status === 'parent_rejected' && (
              <div className="mt-5 rounded-2xl bg-rose-50/90 border border-rose-200/80 px-4 py-3 text-xs text-rose-800 flex items-start gap-2.5 leading-relaxed">
                <XCircle size={15} className="mt-0.5 flex-shrink-0" />
                The parent declined this request, so it cannot be approved from the normal queue. If there is a genuine emergency, use Emergency Override to issue a pass instead.
              </div>
            )}

            {['pending', 'parent_approved'].includes(selectedPass.status) && (
              <div className="mt-6 pt-5 border-t border-border/80 space-y-3.5 flex-shrink-0">
                <div className="float-label-group">
                  <textarea
                    id="warden-note"
                    placeholder=" "
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    className="resize-none"
                    rows={2}
                    maxLength={200}
                  />
                  <label htmlFor="warden-note">Optional note for student…</label>
                </div>
                <div className="flex gap-2.5">
                  <button className="btn btn-danger-outline flex-1 h-11" onClick={handleReject} disabled={actionLoading}>
                    {actionLoading ? <Loader className="animate-spin" size={16} /> : <X size={16} />} Reject
                  </button>
                  <button className="btn btn-success flex-1 h-11" onClick={handleApprove} disabled={actionLoading}>
                    {actionLoading ? <Loader className="animate-spin" size={16} /> : <ShieldCheck size={16} />} Approve
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </SidePanel>
    </div>
  );
};

export default WardenRequestsPage;
