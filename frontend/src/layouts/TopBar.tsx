import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileText, User as UserIcon, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import NotificationBell from '../components/ui/NotificationBell';
import { subscribeStudentPasses, subscribeAllPasses, type GatePass } from '../services/passService';
import { subscribeUsers, type UserRecord } from '../services/userService';
import { reasonLabel, statusLabel, parsePassQrPayload } from '../utils/passUtils';

const AVATAR_COLORS: Record<string, string> = {
  student: 'from-sky-400 to-indigo-500',
  warden: 'from-violet-400 to-fuchsia-500',
  guard: 'from-amber-400 to-orange-500',
  admin: 'from-rose-400 to-pink-600',
  parent: 'from-emerald-400 to-teal-500',
};

const ROLE_TINT: Record<string, string> = {
  student: 'bg-sky-50 text-sky-700 border-sky-100',
  warden: 'bg-violet-50 text-violet-700 border-violet-100',
  guard: 'bg-amber-50 text-amber-700 border-amber-100',
  admin: 'bg-rose-50 text-rose-700 border-rose-100',
  parent: 'bg-emerald-50 text-emerald-700 border-emerald-100',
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
  const inputRef = useRef<HTMLInputElement>(null);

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

  // ⌘K / Ctrl+K jumps straight into the search box.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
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
    : 'Search students, passes, USN...';

  return (
    <header className="sticky top-0 z-30 h-[76px] flex-shrink-0 px-4 sm:px-6 lg:px-8 pt-4 pb-2 pointer-events-none">
      <div className="pointer-events-auto h-full flex items-center gap-3 sm:gap-4 rounded-2xl border border-white/70 bg-white/70 backdrop-blur-xl shadow-[0_10px_40px_-18px_rgba(76,29,149,0.28)] px-3 sm:px-4">
        {/* Search */}
        <div className="flex-1 max-w-lg relative" ref={boxRef}>
          <form onSubmit={handleSubmit} className="relative group">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-accent-primary transition-colors" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              placeholder={placeholder}
              className="w-full h-11 pl-10 pr-16 text-sm font-medium text-text-primary placeholder:text-text-muted/80 bg-bg-muted/60 hover:bg-bg-muted border border-transparent focus:bg-white focus:border-accent-primary/40 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] rounded-xl transition-all duration-200"
            />
            {query ? (
              <button
                type="button"
                onClick={() => { setQuery(''); setOpen(false); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md border border-border bg-white text-[10px] font-bold text-text-muted shadow-sm">
                <span className="text-[11px]">⌘</span>K
              </kbd>
            )}
          </form>

          {showDropdown && (
            <div className="absolute mt-2 w-full min-w-[300px] max-w-lg bg-white/95 backdrop-blur-xl rounded-2xl shadow-xl border border-border z-50 overflow-hidden max-h-[420px] overflow-y-auto animate-pop-in">
              {matchedStudents.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 pt-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">Students</p>
                  {matchedStudents.map((u) => (
                    <button
                      key={u.uid}
                      onMouseDown={(e) => { e.preventDefault(); goToStudent(u); }}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-brand-50 text-left transition-colors"
                    >
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                        <UserIcon size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate">{u.name || 'Unnamed student'}</p>
                        <p className="text-[11px] text-text-muted truncate font-mono">
                          {u.usn || '—'} {u.hostel ? `· ${u.hostel}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {matchedPasses.length > 0 && (
                <div className={`p-2 ${matchedStudents.length > 0 ? 'border-t border-border' : ''}`}>
                  <p className="px-2.5 pt-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">
                    {isStudent ? 'Your Passes' : 'Passes'}
                  </p>
                  {matchedPasses.map((p) => (
                    <button
                      key={p.id}
                      onMouseDown={(e) => { e.preventDefault(); goToPass(p); }}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-brand-50 text-left transition-colors"
                    >
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                        <FileText size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-text-primary truncate">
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
                <div className="px-4 py-7 text-center">
                  <p className="text-sm text-text-muted">No matches for “{query.trim()}”</p>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); handleSubmit(e as unknown as React.FormEvent); }}
                    className="text-xs text-accent-primary font-semibold hover:underline mt-2"
                  >
                    Open {isStudent ? 'My Passes' : 'Gate Pass Requests'} →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          <NotificationBell />

          {/* Avatar */}
          <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-border/80">
            <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${gradClass} p-[2px] shadow-md flex-shrink-0`}>
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                <span className="text-[11px] font-extrabold bg-gradient-to-br from-ink-800 to-brand-700 bg-clip-text text-transparent">{initials}</span>
              </div>
            </div>
            <div className="hidden sm:flex flex-col">
              <p className="text-[13px] font-bold text-text-primary leading-tight max-w-[160px] truncate">{user?.name}</p>
              <span className={`mt-0.5 inline-flex w-fit items-center px-1.5 py-px rounded-md border text-[9px] font-bold uppercase tracking-[0.12em] ${ROLE_TINT[user?.role || 'student'] || ROLE_TINT.student}`}>
                {user?.role}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopBar;
