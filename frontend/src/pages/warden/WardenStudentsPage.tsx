import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, AlertTriangle, RefreshCw, Users, ShieldOff, GraduationCap, Building2, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { subscribeUsers, type UserRecord } from '../../services/userService';
import { subscribeAllPasses, type GatePass } from '../../services/passService';

type FilterType = 'all' | 'violations' | 'suspended';

const AVATAR_GRADS = [
  'from-sky-400 to-indigo-500',
  'from-violet-500 to-fuchsia-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500',
  'from-rose-400 to-pink-600',
];

const WardenStudentsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [students, setStudents] = useState<UserRecord[]>([]);
  const [passes, setPasses] = useState<GatePass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [passesLoading, setPassesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [filter, setFilter] = useState<FilterType>('all');
  const [reloadKey, setReloadKey] = useState(0);

  // Wardens only see students of their own hostel; admins see everyone.
  const hostelScope = user?.role === 'warden' ? user?.hostel || undefined : undefined;

  useEffect(() => {
    setIsLoading(true);
    setError(null);

    const unsub = subscribeUsers(
      (users) => {
        const list = users.filter(
          (u) => u.role === 'student' && (!hostelScope || u.hostel === hostelScope)
        );
        setStudents(list);
        setIsLoading(false);
      },
      hostelScope ? { role: 'student', hostel: hostelScope } : { role: 'student' },
      (err) => {
        setError(err.message || 'Failed to load students.');
        setIsLoading(false);
      }
    );
    return unsub;
  }, [hostelScope, reloadKey]);

  useEffect(() => {
    setPassesLoading(true);
    const unsub = subscribeAllPasses(
      (data) => {
        setPasses(data);
        setPassesLoading(false);
      },
      hostelScope,
      () => setPassesLoading(false)
    );
    return unsub;
  }, [hostelScope, reloadKey]);

  const statsByStudent = useMemo(() => {
    const map = new Map<string, { total: number; late: number; returned: number }>();
    for (const p of passes) {
      const s = map.get(p.studentId) ?? { total: 0, late: 0, returned: 0 };
      if (p.status !== 'rejected' && p.status !== 'parent_rejected' && p.status !== 'pending') s.total += 1;
      if (p.isLate) s.late += 1;
      if (p.status === 'returned') s.returned += 1;
      map.set(p.studentId, s);
    }
    return map;
  }, [passes]);

  const filteredStudents = students.filter((s) => {
    const stats = statsByStudent.get(s.uid);
    if (filter === 'violations' && !(stats && stats.late > 0)) return false;
    if (filter === 'suspended' && !s.suspended) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.usn || '').toLowerCase().includes(q) ||
      (s.room || '').toLowerCase().includes(q) ||
      (s.phone || '').includes(q)
    );
  });

  const totalViolators = students.filter((s) => (statsByStudent.get(s.uid)?.late ?? 0) > 0).length;
  const suspendedCount = students.filter((s) => s.suspended).length;
  const loading = isLoading || passesLoading;

  return (
    <div className="space-y-6 page-enter h-[calc(100vh-100px)] flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 flex-shrink-0">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-violet-700 shadow-sm">
              <Sparkles size={11} className="text-fuchsia-500" /> Student Directory
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-text-muted">
              <Building2 size={12} /> {hostelScope ?? 'All hostels'}
            </span>
          </div>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            Hostel <span className="text-gradient">Students</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">
            {students.length} student{students.length === 1 ? '' : 's'} · {totalViolators} with late returns · {suspendedCount} suspended
          </p>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col flex-1 min-h-0">
        {/* Header/Controls */}
        <div className="relative p-4 border-b border-border/70 flex flex-col sm:flex-row justify-between gap-4 flex-shrink-0">
          <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
          <div className="flex gap-1.5 p-1 rounded-2xl bg-bg-muted/70 w-fit max-w-full overflow-x-auto hide-scrollbar">
            {([
              { key: 'all', label: 'All' },
              { key: 'violations', label: `Late Returns (${totalViolators})` },
              { key: 'suspended', label: 'Suspended' },
            ] as { key: FilterType; label: string }[]).map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-extrabold whitespace-nowrap transition-all duration-200 ${
                  filter === f.key
                    ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                    : 'text-text-secondary hover:bg-white hover:text-text-primary'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative max-w-sm w-full">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search by name, USN, room..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 text-sm font-medium border border-border/80 rounded-xl bg-white/85 focus:border-brand-400 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
            />
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton h-14 rounded-2xl" />)}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-20 text-center gap-3 px-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_12px_24px_-10px_rgba(244,63,94,0.75)]">
                <AlertTriangle size={24} />
              </div>
              <p className="font-extrabold font-sora text-text-primary">Could not load students</p>
              <p className="text-sm text-text-muted max-w-sm">{error}</p>
              <button onClick={() => setReloadKey(k => k + 1)} className="btn btn-secondary h-10 px-4 text-sm gap-2 mt-2">
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center gap-2 px-6">
              <div className="w-14 h-14 rounded-2xl icon-orb">
                <Users size={24} />
              </div>
              <p className="font-extrabold font-sora text-text-primary mt-2">No students found</p>
              <p className="text-sm text-text-muted max-w-sm">
                {students.length === 0
                  ? 'No students have signed in yet. Invite students from the admin panel.'
                  : 'Try a different search or filter.'}
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
                <tr>
                  <th className="!cursor-default">Student</th>
                  <th className="!cursor-default">Room</th>
                  <th className="!cursor-default">Contact</th>
                  <th className="!cursor-default">Parent Contact</th>
                  <th className="text-center !cursor-default">Passes</th>
                  <th className="text-center !cursor-default">Late Returns</th>
                  <th className="!cursor-default">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student, idx) => {
                  const stats = statsByStudent.get(student.uid) ?? { total: 0, late: 0, returned: 0 };
                  const grad = AVATAR_GRADS[idx % AVATAR_GRADS.length];
                  return (
                    <tr key={student.uid} className="group">
                      <td>
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center font-extrabold text-[11px] shadow-[0_8px_16px_-8px_rgba(99,102,241,0.7)] flex-shrink-0`}>
                            {(student.name || 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-text-primary text-[13.5px] truncate">{student.name || 'Unnamed student'}</div>
                            <div className="text-[11px] text-text-muted font-mono">{student.usn || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-text-primary bg-bg-muted/70 px-2.5 py-1 rounded-lg">
                          {student.room || '—'}
                        </span>
                      </td>
                      <td className="text-[12.5px] font-mono text-text-secondary">{student.phone || '—'}</td>
                      <td className="text-[12.5px] font-mono text-text-secondary">
                        {student.parentPhone || student.parentEmail || '—'}
                      </td>
                      <td className="text-center">
                        <span className="font-extrabold text-text-primary bg-bg-muted/70 px-2.5 py-1 rounded-lg border border-border/70 tabular-nums">{stats.total}</span>
                      </td>
                      <td className="text-center">
                        {stats.late > 0 ? (
                          <span className="inline-flex items-center gap-1 font-extrabold bg-rose-50 text-rose-600 px-2.5 py-1 rounded-lg border border-rose-200/80 text-[12px]">
                            <AlertTriangle size={12} /> {stats.late}
                          </span>
                        ) : (
                          <span className="text-text-muted font-semibold">—</span>
                        )}
                      </td>
                      <td>
                        {student.suspended ? (
                          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-full border border-rose-200/80">
                            <ShieldOff size={11} /> Suspended
                          </span>
                        ) : !student.profileComplete ? (
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-full border border-amber-200/80">
                            <GraduationCap size={11} /> Profile Incomplete
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-full border border-emerald-200/80">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default WardenStudentsPage;
