import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, AlertTriangle, RefreshCw, Users, ShieldOff } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { subscribeUsers, type UserRecord } from '../../services/userService';
import { subscribeAllPasses, type GatePass } from '../../services/passService';

type FilterType = 'all' | 'violations' | 'suspended';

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
  const loading = isLoading || passesLoading;

  return (
    <div className="space-y-6 page-enter h-[calc(100vh-100px)] flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">Student Directory</h1>
          <p className="text-text-muted mt-1 text-sm">
            {hostelScope ? `${hostelScope} · ` : 'All hostels · '}
            {students.length} student{students.length === 1 ? '' : 's'} · {totalViolators} with late returns
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-border shadow-sm flex flex-col flex-1 min-h-0">
        {/* Header/Controls */}
        <div className="p-4 border-b border-border flex flex-col sm:flex-row justify-between gap-4 flex-shrink-0 bg-gray-50/50">
          <div className="flex gap-2 bg-bg-muted p-1 rounded-lg w-fit">
            {([
              { key: 'all', label: 'All' },
              { key: 'violations', label: `Late Returns (${totalViolators})` },
              { key: 'suspended', label: 'Suspended' },
            ] as { key: FilterType; label: string }[]).map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors ${filter === f.key ? 'bg-white text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative max-w-sm w-full">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search by Name, USN, Room..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-input bg-white focus:border-accent-primary outline-none"
            />
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center py-20 text-text-muted">
              <RefreshCw className="animate-spin mr-2" size={20} /> Loading students…
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
              <AlertTriangle size={32} className="text-red-500" />
              <p className="font-semibold text-text-primary">Could not load students</p>
              <p className="text-sm text-text-muted max-w-sm">{error}</p>
              <button onClick={() => setReloadKey(k => k + 1)} className="btn btn-secondary text-sm gap-2">
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
              <Users size={32} className="text-text-muted/50" />
              <p className="font-semibold text-text-primary">No students found</p>
              <p className="text-sm text-text-muted">
                {students.length === 0
                  ? 'No students have signed in yet. Invite students from the admin panel.'
                  : 'Try a different search or filter.'}
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead className="sticky top-0 bg-bg-muted z-10">
                <tr>
                  <th>Student</th>
                  <th>Room</th>
                  <th>Contact</th>
                  <th>Parent Contact</th>
                  <th className="text-center">Passes</th>
                  <th className="text-center">Late Returns</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map(student => {
                  const stats = statsByStudent.get(student.uid) ?? { total: 0, late: 0, returned: 0 };
                  return (
                    <tr key={student.uid} className="hover:bg-bg-muted transition-colors">
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shadow-blue-500/20">
                            {(student.name || 'S')[0].toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-text-primary">{student.name || 'Unnamed student'}</div>
                            <div className="text-xs text-text-muted font-mono">{student.usn || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-sm font-medium">{student.room || '—'}</td>
                      <td className="text-sm font-mono text-text-secondary">{student.phone || '—'}</td>
                      <td className="text-sm font-mono text-text-secondary">
                        {student.parentPhone || student.parentEmail || '—'}
                      </td>
                      <td className="text-center">
                        <span className="font-bold text-text-primary bg-bg-base px-2 py-1 rounded border border-border">{stats.total}</span>
                      </td>
                      <td className="text-center">
                        {stats.late > 0 ? (
                          <span className="inline-flex items-center gap-1 font-bold bg-red-50 text-red-600 px-2 py-1 rounded border border-red-200">
                            <AlertTriangle size={12} /> {stats.late}
                          </span>
                        ) : (
                          <span className="text-text-muted font-semibold">—</span>
                        )}
                      </td>
                      <td>
                        {student.suspended ? (
                          <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded border border-red-200">
                            <ShieldOff size={11} /> Suspended
                          </span>
                        ) : !student.profileComplete ? (
                          <span className="bg-amber-50 text-amber-700 px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded border border-amber-200">
                            Profile Incomplete
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded border border-emerald-200">
                            Active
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
