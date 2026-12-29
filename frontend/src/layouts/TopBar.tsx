import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileText, User as UserIcon, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import NotificationBell from '../components/ui/NotificationBell';
import { subscribeStudentPasses, subscribeAllPasses, type GatePass } from '../services/passService';
import { subscribeUsers, type UserRecord } from '../services/userService';
import { reasonLabel, statusLabel, parsePassQrPayload } from '../utils/passUtils';

const AVATAR_COLORS: Record<string, string> = {
  student: 'from-blue-400 to-blue-600',
  warden: 'from-purple-400 to-purple-600',
  guard: 'from-amber-400 to-amber-600',
  admin: 'from-red-400 to-red-600',
  parent: 'from-emerald-400 to-emerald-600',
};

const TopBar: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const initials = user?.name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'PM';
  const gradClass = AVATAR_COLORS[user?.role || 'student'] || AVATAR_COLORS.student;

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [passes, setPasses] = useState<GatePass[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  const isStudent = user?.role === 'student';
  const isStaff = user?.role === 'warden' || user?.role === 'admin';

  // Subscribe to searchable data for the signed-in role.
  useEffect(() => {
    if (!user?.uid) return;
    if (isStudent) {
      return subscribeStudentPasses(user.uid, setPasses, () => setPasses([]));
    }
    if (isStaff) {
      const isWarden = user.role === 'warden';
      const hostelId = isWarden ? (user.hostel || undefined) : undefined;
      const unsubPasses = subscribeAllPasses(setPasses, hostelId, () => setPasses([]));
      // Wardens may only read students of their own hostel (Firestore rules),
      // so the users query must be scoped the same way as the pass query.
      let unsubUsers: () => void = () => {};
      if (isWarden) {
        if (hostelId) {
          unsubUsers = subscribeUsers(setUsers, { role: 'student', hostel: hostelId }, () => setUsers([]));
        } else {
          setUsers([]);
        }
      } else {
        unsubUsers = subscribeUsers(setUsers, undefined, () => setUsers([]));
      }
      return () => { unsubPasses(); unsubUsers(); };
    }
    setPasses([]);
    setUsers([]);
  }, [user?.uid, user?.role, user?.hostel, isStudent, isStaff]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const q = query.trim().toLowerCase();

  const matchedPasses = useMemo(() => {
    if (!q) return [];
    return passes.filter((p) => {
      const hay = [
        p.studentName, p.usn, p.reasonDetail, reasonLabel(p.reason), statusLabel(p.status), p.id, p.room,
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    }).slice(0, 6);
  }, [passes, q]);

  const matchedStudents = useMemo(() => {
    if (!q || !isStaff) return [];
    return users.filter((u) => u.role === 'student').filter((u) => {
      const hay = [u.name, u.usn, u.phone, u.room, u.hostel].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    }).slice(0, 4);
  }, [users, q, isStaff]);

  const showDropdown = open && q.length > 0;

  const goToPass = (p: GatePass) => {
    setOpen(false);
    setQuery('');
    if (isStudent) {
      navigate(`/student/pass/${p.id}`);
    } else {
      navigate(`/warden/requests?q=${encodeURIComponent(p.studentName || p.usn || '')}`);
    }
  };

  const goToStudent = (u: UserRecord) => {
    setOpen(false);
    setQuery('');
    const term = u.name || u.usn || u.phone || '';
    navigate(user?.role === 'admin'
      ? `/admin/users?q=${encodeURIComponent(term)}`
      : `/warden/students?q=${encodeURIComponent(term)}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q) return;

    // A pasted PassMate ID or link goes straight to the pass/verify flow.
    if (/^passmate:/i.test(query.trim()) || /\/(student\/pass|guard\/verify|parent\/approve)\//.test(query)) {
      const id = parsePassQrPayload(query);
      if (id) {
        setOpen(false);
        setQuery('');
        if (isStudent) navigate(`/student/pass/${id}`);
        else if (user?.role === 'warden' || user?.role === 'admin') navigate(`/warden/requests?q=${encodeURIComponent(id)}`);
        return;
      }
    }

    if (matchedPasses.length > 0) return goToPass(matchedPasses[0]);
    if (matchedStudents.length > 0) return goToStudent(matchedStudents[0]);

    setOpen(false);
    if (isStudent) navigate(`/student/history`);
    else if (isStaff) navigate(`/warden/requests?q=${encodeURIComponent(query.trim())}`);
  };

  const placeholder = isStudent
    ? 'Search your passes...'
    : user?.role === 'admin'
    ? 'Search students, passes, USN...'
    : 'Search students, passes, USN...';

  return (
    <header className="h-16 bg-white border-b border-border flex items-center px-4 sm:px-6 gap-4 flex-shrink-0 sticky top-0 z-30">
      {/* Search */}
      <div className="flex-1 max-w-md" ref={boxRef}>
        <form onSubmit={handleSubmit} className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            className="w-full pl-9 pr-8 py-2 text-sm border border-border rounded-input bg-bg-muted focus:bg-white focus:border-accent-primary focus:outline-none focus:shadow-[0_0_0_3px_rgba(47,111,237,0.1)] transition-all duration-200"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(''); setOpen(false); }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </form>

        {showDropdown && (
          <div className="absolute mt-1 w-full max-w-md bg-white rounded-xl shadow-xl border border-border z-50 overflow-hidden max-h-96 overflow-y-auto">
            {matchedStudents.length > 0 && (
              <div className="p-1.5">
                <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">Students</p>
                {matchedStudents.map((u) => (
                  <button
                    key={u.uid}
                    onMouseDown={(e) => { e.preventDefault(); goToStudent(u); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-bg-muted text-left"
                  >
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-accent-primary flex items-center justify-center flex-shrink-0">
                      <UserIcon size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text-primary truncate">{u.name || 'Unnamed student'}</p>
                      <p className="text-[11px] text-text-muted truncate font-mono">
                        {u.usn || '—'} {u.hostel ? `· ${u.hostel}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {matchedPasses.length > 0 && (
              <div className={`p-1.5 ${matchedStudents.length > 0 ? 'border-t border-border' : ''}`}>
                <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  {isStudent ? 'Your Passes' : 'Passes'}
                </p>
                {matchedPasses.map((p) => (
                  <button
                    key={p.id}
                    onMouseDown={(e) => { e.preventDefault(); goToPass(p); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-bg-muted text-left"
                  >
                    <div className="w-7 h-7 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
                      <FileText size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text-primary truncate">
                        {isStudent ? reasonLabel(p.reason) : `${p.studentName || 'Student'} — ${reasonLabel(p.reason)}`}
                      </p>
                      <p className="text-[11px] text-text-muted truncate font-mono">
                        {statusLabel(p.status)} · #{p.id.slice(0, 8)} {p.reasonDetail ? `· ${p.reasonDetail}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {matchedPasses.length === 0 && matchedStudents.length === 0 && (
              <div className="px-4 py-6 text-center">
                <p className="text-sm text-text-muted">No matches for “{query.trim()}”</p>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); handleSubmit(e as unknown as React.FormEvent); }}
                  className="text-xs text-accent-primary font-medium hover:underline mt-1.5"
                >
                  Open {isStudent ? 'My Passes' : 'Gate Pass Requests'} →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 ml-auto">
        <NotificationBell />
        {/* Avatar */}
        <div className="flex items-center gap-2.5 pl-2 border-l border-border">
          <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${gradClass} flex items-center justify-center text-white text-xs font-bold flex-shrink-0`}>
            {initials}
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-text-primary leading-tight">{user?.name}</p>
            <p className="text-[11px] text-text-muted leading-tight capitalize">{user?.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopBar;
