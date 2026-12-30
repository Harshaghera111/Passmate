import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, AlertCircle, Info, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuthStore } from '../../store/authStore';
import { subscribeStudentPasses, subscribeAllPasses, type GatePass } from '../../services/passService';
import { reasonLabel } from '../../utils/passUtils';

type NotifType = 'pending' | 'alert' | 'info' | 'success' | 'warning';

interface AppNotification {
  id: string;
  type: NotifType;
  message: string;
  ts: Date;
  href: string;
}

const ICON_MAP: Record<NotifType, React.ReactNode> = {
  pending: <Clock size={14} className="text-amber-500" />,
  alert: <AlertCircle size={14} className="text-red-500" />,
  info: <Info size={14} className="text-blue-500" />,
  success: <CheckCircle2 size={14} className="text-emerald-500" />,
  warning: <AlertCircle size={14} className="text-amber-500" />,
};

function readKey(uid: string) {
  return `passmate_read_notifs_${uid}`;
}

function buildStudentNotifications(passes: GatePass[]): AppNotification[] {
  const now = Date.now();
  const out: AppNotification[] = [];

  for (const p of passes) {
    const reason = reasonLabel(p.reason);
    const base = `/student/pass/${p.id}`;
    const ts = p.parentApprovedAt ?? p.wardenApprovedAt ?? p.createdAt;

    if (p.status === 'pending' && (p.parentApproved === null || p.parentApproved === undefined)) {
      out.push({
        id: `${p.id}:pending-parent`,
        type: 'pending',
        message: `Action needed: share the parent approval link for your ${reason} pass (#${p.id.slice(0, 6)}).`,
        ts,
        href: base,
      });
    } else if (p.status === 'parent_approved') {
      out.push({
        id: `${p.id}:parent-approved`,
        type: 'info',
        message: `Your parent approved your ${reason} request. Waiting for warden approval.`,
        ts,
        href: base,
      });
    } else if (p.status === 'parent_rejected') {
      out.push({
        id: `${p.id}:parent-rejected`,
        type: 'alert',
        message: `Your parent declined your ${reason} request${p.parentNote ? `: "${p.parentNote}"` : '.'}`,
        ts,
        href: base,
      });
    } else if (p.status === 'rejected') {
      out.push({
        id: `${p.id}:rejected`,
        type: 'alert',
        message: `Your ${reason} request was rejected by the warden${p.wardenNote ? `: "${p.wardenNote}"` : '.'}`,
        ts,
        href: base,
      });
    } else if (p.status === 'approved') {
      out.push({
        id: `${p.id}:approved`,
        type: 'success',
        message: `Your ${reason} gate pass is approved! Show the QR code at the gate.`,
        ts,
        href: base,
      });
    } else if (p.status === 'active' && p.expectedReturn.getTime() < now) {
      out.push({
        id: `${p.id}:overdue`,
        type: 'alert',
        message: `You are past the expected return time for your ${reason} pass. Please return to campus.`,
        ts: p.expectedReturn,
        href: base,
      });
    } else if (p.status === 'returned') {
      out.push({
        id: `${p.id}:returned`,
        type: p.isLate ? 'warning' : 'success',
        message: p.isLate
          ? `You returned late from your ${reason} pass. Late returns are recorded.`
          : `Welcome back! Your ${reason} gate pass is closed.`,
        ts: p.entryTime ?? ts,
        href: base,
      });
    } else if (p.status === 'expired') {
      out.push({
        id: `${p.id}:expired`,
        type: 'alert',
        message: `Your ${reason} pass expired before it was used.`,
        ts,
        href: base,
      });
    }
  }

  return out.sort((a, b) => b.ts.getTime() - a.ts.getTime()).slice(0, 15);
}

function buildStaffNotifications(passes: GatePass[], role: string): AppNotification[] {
  const now = Date.now();
  const out: AppNotification[] = [];
  const href = role === 'admin' ? '/warden/requests' : '/warden/requests';

  for (const p of passes) {
    const who = p.studentName || 'A student';
    const reason = reasonLabel(p.reason);

    if (p.status === 'pending' && (p.parentApproved === null || p.parentApproved === undefined)) {
      out.push({
        id: `${p.id}:awaiting-parent`,
        type: 'pending',
        message: `New ${reason} request from ${who} — awaiting parent approval.`,
        ts: p.createdAt,
        href,
      });
    } else if (p.status === 'parent_approved') {
      out.push({
        id: `${p.id}:ready-for-warden`,
        type: 'warning',
        message: `${who}'s parent approved the ${reason} pass. Ready for warden review.`,
        ts: p.parentApprovedAt ?? p.createdAt,
        href,
      });
    } else if (p.status === 'active' && p.expectedReturn.getTime() < now) {
      out.push({
        id: `${p.id}:overdue`,
        type: 'alert',
        message: `${who} is past the expected return time (${p.expectedReturn.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}) — ${reason}.`,
        ts: p.expectedReturn,
        href,
      });
    }
  }

  return out.sort((a, b) => b.ts.getTime() - a.ts.getTime()).slice(0, 15);
}

const NotificationBell: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [passes, setPasses] = useState<GatePass[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const ref = React.useRef<HTMLDivElement>(null);

  // Load persisted "read" markers for this user.
  useEffect(() => {
    if (!user?.uid) { setReadIds(new Set()); return; }
    try {
      const raw = localStorage.getItem(readKey(user.uid));
      const arr = raw ? (JSON.parse(raw) as string[]) : [];
      setReadIds(new Set(Array.isArray(arr) ? arr : []));
    } catch {
      setReadIds(new Set());
    }
  }, [user?.uid]);

  const persistRead = (next: Set<string>) => {
    setReadIds(next);
    if (!user?.uid) return;
    try {
      // Keep only a bounded history of read IDs.
      localStorage.setItem(readKey(user.uid), JSON.stringify([...next].slice(-200)));
    } catch { /* storage unavailable */ }
  };

  // Real-time pass subscription scoped to the signed-in user's role.
  useEffect(() => {
    if (!user?.uid) { setPasses([]); return; }
    if (user.role === 'student') {
      return subscribeStudentPasses(user.uid, setPasses, () => setPasses([]));
    }
    if (user.role === 'warden' || user.role === 'admin') {
      const hostelId = user.role === 'warden' ? (user.hostel || undefined) : undefined;
      return subscribeAllPasses(setPasses, hostelId, () => setPasses([]));
    }
    setPasses([]);
  }, [user?.uid, user?.role, user?.hostel]);

  const notifications = useMemo<AppNotification[]>(() => {
    if (!user) return [];
    if (user.role === 'student') return buildStudentNotifications(passes);
    if (user.role === 'warden' || user.role === 'admin') return buildStaffNotifications(passes, user.role);
    return [];
  }, [passes, user]);

  const unread = notifications.filter((n) => !readIds.has(n.id)).length;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markAllRead = () => {
    const next = new Set(readIds);
    notifications.forEach((n) => next.add(n.id));
    persistRead(next);
  };

  const handleClick = (n: AppNotification) => {
    const next = new Set(readIds);
    next.add(n.id);
    persistRead(next);
    setOpen(false);
    navigate(n.href);
  };

  const viewAllHref = user?.role === 'student' ? '/student/history' : '/warden/requests';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-white/60 hover:bg-white border border-transparent hover:border-border transition-all duration-200 hover:shadow-sm"
        aria-label="Notifications"
      >
        <Bell size={19} className="text-text-secondary" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-gradient-to-br from-rose-500 to-pink-600 text-white text-[9.5px] font-extrabold rounded-full flex items-center justify-center ring-2 ring-white shadow-[0_4px_10px_-2px_rgba(244,63,94,0.7)]">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 w-[340px] max-w-[calc(100vw-2rem)] bg-white/95 backdrop-blur-2xl rounded-[24px] shadow-[0_30px_70px_-24px_rgba(76,29,149,0.45)] border border-border/80 z-50 panel-enter overflow-hidden">
          <div className="relative flex items-center justify-between px-4 py-3.5 border-b border-border/70">
            <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400 to-transparent" />
            <h3 className="font-extrabold text-sm text-text-primary font-sora tracking-tight">Notifications</h3>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-[11px] font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded-full transition-colors">
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-border max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell size={24} className="mx-auto text-text-muted/40 mb-2" />
                <p className="text-sm text-text-muted">You're all caught up.</p>
              </div>
            ) : (
              notifications.map((n) => {
                const read = readIds.has(n.id);
                return (
                  <div
                    key={n.id}
                    onClick={() => handleClick(n)}
                    className={`flex gap-3 px-4 py-3 cursor-pointer transition-colors border-l-2 ${read ? 'bg-white border-transparent hover:bg-bg-muted/50' : 'bg-brand-50/60 border-brand-500 hover:bg-brand-50'}`}
                  >
                    <div className="mt-0.5 flex-shrink-0">{ICON_MAP[n.type]}</div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs leading-relaxed ${read ? 'text-text-secondary' : 'text-text-primary font-medium'}`}>
                        {n.message}
                      </p>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        {formatDistanceToNow(n.ts, { addSuffix: true })}
                      </p>
                    </div>
                    {!read && <div className="w-2 h-2 rounded-full bg-accent-primary flex-shrink-0 mt-1.5" />}
                  </div>
                );
              })
            )}
          </div>
          <div className="px-4 py-2.5 border-t border-border">
            <button
              onClick={() => { setOpen(false); navigate(viewAllHref); }}
              className="text-xs text-brand-700 font-bold hover:underline w-full text-center flex items-center justify-center gap-1"
            >
              View all {user?.role === 'student' ? 'passes' : 'requests'}
              <span aria-hidden>→</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
