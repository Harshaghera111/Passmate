import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  Search, Plus, Clock, ArrowRight, Ticket, CheckCircle2, XCircle, QrCode,
  CalendarDays, History as HistoryIcon, MapPin, Filter,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { subscribeStudentPasses, type GatePass } from '../../services/passService';
import StatusPill from '../../components/ui/StatusPill';
import { reasonLabel } from '../../utils/passUtils';

type FilterType = 'all' | 'pending' | 'approved' | 'rejected';

const matchesFilter = (pass: GatePass, filter: FilterType): boolean => {
  if (filter === 'all') return true;
  if (filter === 'pending')  return ['pending', 'parent_approved', 'parent_rejected'].includes(pass.status);
  if (filter === 'approved') return ['approved', 'active', 'returned'].includes(pass.status);
  if (filter === 'rejected') return pass.status === 'rejected';
  return true;
};

const STATUS_ACCENT: Record<string, { dot: string; orb: string; bar: string; icon: React.ReactNode }> = {
  pending:         { dot: 'bg-amber-500',   orb: 'from-amber-400 to-orange-500',   bar: 'from-amber-400 to-orange-500',   icon: <Clock size={18} /> },
  parent_approved: { dot: 'bg-amber-500',   orb: 'from-amber-400 to-orange-500',   bar: 'from-amber-400 to-orange-500',   icon: <Clock size={18} /> },
  parent_rejected: { dot: 'bg-rose-500',    orb: 'from-rose-400 to-pink-600',      bar: 'from-rose-400 to-pink-600',      icon: <XCircle size={18} /> },
  approved:        { dot: 'bg-emerald-500', orb: 'from-emerald-400 to-teal-500',   bar: 'from-emerald-400 to-teal-500',   icon: <QrCode size={18} /> },
  rejected:        { dot: 'bg-rose-500',    orb: 'from-rose-400 to-pink-600',      bar: 'from-rose-400 to-pink-600',      icon: <XCircle size={18} /> },
  active:          { dot: 'bg-indigo-500',  orb: 'from-indigo-500 to-fuchsia-500', bar: 'from-indigo-500 to-fuchsia-500', icon: <MapPin size={18} /> },
  returned:        { dot: 'bg-teal-500',    orb: 'from-emerald-400 to-teal-500',   bar: 'from-emerald-400 to-teal-500',   icon: <CheckCircle2 size={18} /> },
  expired:         { dot: 'bg-slate-400',   orb: 'from-slate-400 to-slate-500',    bar: 'from-slate-300 to-slate-400',    icon: <Clock size={18} /> },
};

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

const HistoryPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate  = useNavigate();

  const [filter,    setFilter]    = useState<FilterType>('all');
  const [search,    setSearch]    = useState('');
  const [passes,    setPasses]    = useState<GatePass[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) return;

    const unsub = subscribeStudentPasses(
      user.uid,
      (data) => {
        setPasses(data);
        setIsLoading(false);
      },
      (err) => {
        console.error('[HistoryPage] Firestore error:', err);
        setIsLoading(false);
      }
    );

    return unsub;
  }, [user?.uid]);

  const filteredPasses = passes.filter(p => {
    if (!matchesFilter(p, filter)) return false;
    const q = search.toLowerCase();
    if (q && !(p.reasonDetail || '').toLowerCase().includes(q) && !(p.reason || '').toLowerCase().includes(q)) return false;
    return true;
  });

  const pendingCount  = passes.filter(p => ['pending', 'parent_approved'].includes(p.status)).length;
  const approvedCount = passes.filter(p => ['approved', 'active', 'returned'].includes(p.status)).length;
  const returnedCount = passes.filter(p => p.status === 'returned').length;

  return (
    <div className="max-w-4xl mx-auto space-y-6 page-enter">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
            <HistoryIcon size={12} className="text-fuchsia-500" /> Pass History
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            My <span className="text-gradient">Gate Passes</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">
            {passes.length} total · {pendingCount} pending · {approvedCount} approved
          </p>
        </div>
        <button
          onClick={() => navigate('/student/request/new')}
          className="btn btn-primary h-11 px-5 self-start sm:self-auto"
        >
          <Plus size={16} /> New Request
        </button>
      </div>

      {/* ── Quick stats ── */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total', value: passes.length, grad: 'from-indigo-500 to-violet-500', icon: <Ticket size={16} /> },
          { label: 'Approved', value: approvedCount, grad: 'from-emerald-400 to-teal-500', icon: <CheckCircle2 size={16} /> },
          { label: 'Returned safely', value: returnedCount, grad: 'from-sky-400 to-indigo-500', icon: <MapPin size={16} /> },
        ].map(s => (
          <div key={s.label} className="surface px-4 py-3.5 flex items-center gap-3">
            <span className={`w-9 h-9 rounded-xl bg-gradient-to-br ${s.grad} text-white flex items-center justify-center flex-shrink-0 shadow-[0_8px_16px_-8px_rgba(99,102,241,0.7)]`}>
              {s.icon}
            </span>
            <div className="min-w-0">
              <p className="text-xl font-extrabold font-sora leading-none tabular-nums">{s.value}</p>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-text-muted mt-1 truncate">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Filters + Search ── */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search by reason or destination..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full h-11 pl-10 pr-4 text-sm font-medium border border-border/80 rounded-2xl bg-white/85 backdrop-blur focus:border-brand-400 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
          />
        </div>

        <div className="flex gap-1.5 p-1 rounded-2xl bg-white/70 backdrop-blur border border-border/70 overflow-x-auto hide-scrollbar w-fit max-w-full">
          {FILTERS.map(f => {
            const count = f.key === 'all' ? passes.length : passes.filter(p => matchesFilter(p, f.key)).length;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={[
                  'px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all duration-200 inline-flex items-center gap-1.5',
                  filter === f.key
                    ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                    : 'text-text-secondary hover:bg-white hover:text-text-primary',
                ].join(' ')}
              >
                {f.label}
                <span className={`text-[10px] rounded-full px-1.5 py-px ${filter === f.key ? 'bg-white/20 text-white' : 'bg-bg-muted text-text-muted'}`}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Pass List ── */}
      <div className="space-y-3.5">
        {isLoading ? (
          [1, 2, 3].map(i => (
            <div key={i} className="surface p-5">
              <div className="flex gap-4">
                <div className="skeleton w-12 h-12 rounded-2xl flex-shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="skeleton h-4 w-2/4" />
                  <div className="skeleton h-3 w-1/3" />
                  <div className="skeleton h-3 w-2/5" />
                </div>
                <div className="skeleton h-6 w-20 rounded-full" />
              </div>
            </div>
          ))
        ) : filteredPasses.length === 0 ? (
          <div className="relative overflow-hidden text-center py-16 px-6 rounded-[28px] bg-white/70 border border-dashed border-border-strong">
            <div className="pointer-events-none absolute inset-0 grid-overlay-ink opacity-60" />
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl icon-orb mx-auto mb-4">
                <Filter size={26} />
              </div>
              <h3 className="font-extrabold font-sora text-lg text-text-primary tracking-tight">
                {passes.length === 0 ? 'No passes yet' : 'No passes match your filter'}
              </h3>
              <p className="text-sm text-text-secondary mt-1.5 max-w-xs mx-auto">
                {passes.length === 0
                  ? 'Submit your first gate pass request to get started.'
                  : 'Try clearing your search or changing the filter.'}
              </p>
              {passes.length === 0 && (
                <button onClick={() => navigate('/student/request/new')} className="btn btn-primary mt-6 h-11 px-6 text-sm">
                  <Plus size={15} /> Request a Pass
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredPasses.map(pass => {
            const accent = STATUS_ACCENT[pass.status] ?? STATUS_ACCENT.expired;
            const cta = pass.status === 'pending' && pass.parentApproved !== true
              ? 'Share Parent Link'
              : ['approved', 'active'].includes(pass.status)
              ? 'View QR'
              : 'View Pass';
            return (
              <div
                key={pass.id}
                onClick={() => navigate(`/student/pass/${pass.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/student/pass/${pass.id}`); }}
                className="group relative overflow-hidden rounded-[24px] bg-white/85 backdrop-blur-xl p-5 border border-border/80 shadow-[0_1px_2px_rgba(20,17,43,0.04),0_12px_30px_-20px_rgba(76,29,149,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-22px_rgba(76,29,149,0.42)] hover:border-brand-200 cursor-pointer"
              >
                {/* Left accent bar */}
                <div className={`absolute left-0 top-5 bottom-5 w-[3.5px] rounded-r-full bg-gradient-to-b ${accent.bar}`} />

                <div className="flex flex-col sm:flex-row gap-4 items-start justify-between">
                  <div className="flex gap-4 flex-1 min-w-0">
                    <span className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${accent.orb} text-white flex items-center justify-center flex-shrink-0 shadow-[0_12px_24px_-12px_rgba(99,102,241,0.75)] transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3`}>
                      {accent.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[15.5px] font-extrabold font-sora text-text-primary truncate tracking-tight">
                          {reasonLabel(pass.reason) || pass.reason || 'Gate Pass'}
                        </h3>
                        {pass.isLate && (
                          <span className="bg-rose-50 text-rose-600 border border-rose-200/80 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-[0.1em]">
                            Late Return
                          </span>
                        )}
                      </div>
                      {pass.reasonDetail && (
                        <p className="text-[13px] text-text-secondary mt-0.5 line-clamp-2">{pass.reasonDetail}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-[11.5px] text-text-muted font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock size={12} /> {format(pass.outTime, 'MMM d, h:mm a')}
                        </span>
                        <ArrowRight size={12} className="text-border-strong hidden sm:block" />
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={12} /> Return by {format(pass.expectedReturn, 'MMM d, h:mm a')}
                        </span>
                      </div>

                      {pass.wardenNote && (
                        <p className="text-xs text-amber-800 bg-amber-50/80 border border-amber-200/70 rounded-xl px-3 py-1.5 mt-2.5 italic">
                          Warden note: “{pass.wardenNote}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end gap-2.5 sm:gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-border/70 w-full sm:w-auto">
                    <StatusPill status={pass.status as any} size="sm" />
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono bg-bg-muted/80 px-2 py-0.5 rounded-full text-text-muted">
                        #{pass.id.slice(0, 8)}
                      </span>
                    </div>
                    <span className="text-[11.5px] font-extrabold text-brand-700 inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                      {cta} <ArrowRight size={12} />
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HistoryPage;
