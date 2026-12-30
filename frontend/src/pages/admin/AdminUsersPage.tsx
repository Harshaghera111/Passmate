import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Search, Plus, Copy, Check, MessageCircle, Trash2, Loader2, ShieldOff,
  ShieldCheck, Pencil, UserPlus, AlertTriangle, Info, Users as UsersIcon, Sparkles, Mail,
} from 'lucide-react';
import SidePanel from '../../components/ui/SidePanel';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import {
  subscribeUsers, subscribeInvites, createInvite, revokeInvite, setUserSuspended,
  updateUserProfile, buildInviteMessage, formatPhoneDisplay,
  type UserRecord, type InviteRecord,
} from '../../services/userService';
import type { UserRole } from '../../services/authService';

type Tab = 'Students' | 'Wardens' | 'Guards' | 'Parents' | 'Invites';

const TAB_ROLE: Record<Exclude<Tab, 'Invites'>, UserRole> = {
  Students: 'student',
  Wardens: 'warden',
  Guards: 'guard',
  Parents: 'parent',
};

const HOSTEL_SUGGESTIONS = ['Cauvery Boys Hostel', 'Tungabhadra Girls Hostel'];

const AVATAR_GRADS = [
  'from-sky-400 to-indigo-500',
  'from-violet-500 to-fuchsia-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500',
  'from-rose-400 to-pink-600',
];

const emptyInviteForm = {
  role: 'student' as UserRole,
  phone: '',
  name: '',
  usn: '',
  room: '',
  hostel: '',
};

const AdminUsersPage: React.FC = () => {
  const { user: actor } = useAuthStore();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('Students');
  const [search, setSearch] = useState(searchParams.get('q') ?? '');

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  // Add-user (invite) panel
  const [showAddUser, setShowAddUser] = useState(false);
  const [inviteForm, setInviteForm] = useState(emptyInviteForm);
  const [inviting, setInviting] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<InviteRecord | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  // Edit-user panel
  const [editUser, setEditUser] = useState<UserRecord | null>(null);
  const [editForm, setEditForm] = useState({ name: '', usn: '', room: '', hostel: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setUsersLoading(true);
    const unsub = subscribeUsers(
      (list) => {
        setUsers(list);
        setUsersLoading(false);
        setLoadError(null);
      },
      undefined,
      (err) => {
        setUsersLoading(false);
        setLoadError(err.message || 'Failed to load users.');
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    setInvitesLoading(true);
    const unsub = subscribeInvites(
      (list) => {
        setInvites(list);
        setInvitesLoading(false);
      },
      () => setInvitesLoading(false)
    );
    return unsub;
  }, []);

  const hostelOptions = useMemo(() => {
    const set = new Set<string>(HOSTEL_SUGGESTIONS);
    users.forEach((u) => { if (u.hostel) set.add(u.hostel); });
    return [...set];
  }, [users]);

  const roleCounts = useMemo(() => ({
    Students: users.filter((u) => u.role === 'student').length,
    Wardens: users.filter((u) => u.role === 'warden').length,
    Guards: users.filter((u) => u.role === 'guard').length,
    Parents: users.filter((u) => u.role === 'parent').length,
  }), [users]);

  const filteredUsers = useMemo(() => {
    if (tab === 'Invites') return [];
    const role = TAB_ROLE[tab];
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.role === role)
      .filter((u) => {
        if (!q) return true;
        return (
          (u.name || '').toLowerCase().includes(q) ||
          (u.usn || '').toLowerCase().includes(q) ||
          (u.phone || '').includes(q) ||
          (u.hostel || '').toLowerCase().includes(q) ||
          (u.room || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [users, tab, search]);

  const filteredInvites = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invites;
    return invites.filter((i) =>
      i.phone.toLowerCase().includes(q) ||
      (i.name || '').toLowerCase().includes(q) ||
      i.role.toLowerCase().includes(q)
    );
  }, [invites, search]);

  // ── Suspend / Reactivate ───────────────────────────────────────────────────
  const handleToggleSuspend = async (target: UserRecord) => {
    if (!actor) return;
    if (target.uid === actor.uid) {
      toast.error('You cannot suspend your own admin account.');
      return;
    }
    const suspending = !target.suspended;
    const label = target.name || target.usn || target.phone || 'this user';
    const ok = window.confirm(
      suspending
        ? `Suspend ${label}? They will be signed out and unable to use PassMate until reactivated.`
        : `Reactivate ${label}? They will be able to sign in again.`
    );
    if (!ok) return;

    setBusyId(target.uid);
    try {
      await setUserSuspended(target.uid, suspending, { uid: actor.uid, name: actor.name }, {
        studentName: target.name,
        hostelId: target.hostel ?? null,
      });
      toast.success(suspending ? `${label} suspended.` : `${label} reactivated.`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update account status.');
    } finally {
      setBusyId(null);
    }
  };

  // ── Edit profile ──────────────────────────────────────────────────────────
  const openEdit = (u: UserRecord) => {
    setEditUser(u);
    setEditForm({ name: u.name || '', usn: u.usn || '', room: u.room || '', hostel: u.hostel || '' });
  };

  const handleSaveEdit = async () => {
    if (!editUser || !actor) return;
    if (!editForm.name.trim()) {
      toast.error('Name cannot be empty.');
      return;
    }
    setSavingEdit(true);
    try {
      await updateUserProfile(editUser.uid, {
        name: editForm.name,
        ...(editUser.role === 'student' ? { usn: editForm.usn, room: editForm.room } : {}),
        hostel: editForm.hostel,
      }, { uid: actor.uid, name: actor.name });
      toast.success('Profile updated.');
      setEditUser(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  // ── Invites ───────────────────────────────────────────────────────────────
  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    const digits = inviteForm.phone.replace(/\D/g, '');
    if (digits.length < 10) {
      toast.error('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!inviteForm.name.trim()) {
      toast.error('Enter the invitee\'s full name.');
      return;
    }
    setInviting(true);
    try {
      const invite = await createInvite({
        phone: inviteForm.phone,
        role: inviteForm.role,
        name: inviteForm.name,
        usn: inviteForm.role === 'student' ? inviteForm.usn : undefined,
        room: inviteForm.role === 'student' ? inviteForm.room : undefined,
        hostel: inviteForm.hostel,
      }, { uid: actor.uid, name: actor.name });
      setCreatedInvite(invite);
      setInviteForm(emptyInviteForm);
      setInviteCopied(false);
      toast.success('Invite created! Share the sign-in instructions with them.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create invite.');
    } finally {
      setInviting(false);
    }
  };

  const copyInviteMessage = async (invite: InviteRecord) => {
    const msg = buildInviteMessage(invite, window.location.origin);
    try {
      await navigator.clipboard.writeText(msg);
      setInviteCopied(true);
      toast.success('Invite message copied');
      window.setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      toast.error('Could not copy automatically.');
    }
  };

  const handleRevokeInvite = async (invite: InviteRecord) => {
    if (!actor) return;
    const ok = window.confirm(`Revoke the invite for ${invite.phone}? They will not be able to sign in with this invite.`);
    if (!ok) return;
    setBusyId(invite.phone);
    try {
      await revokeInvite(invite.phone, { uid: actor.uid, name: actor.name });
      toast.success('Invite revoked.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to revoke invite.');
    } finally {
      setBusyId(null);
    }
  };

  const closeAddPanel = () => {
    setShowAddUser(false);
    setCreatedInvite(null);
    setInviteForm(emptyInviteForm);
    setInviteCopied(false);
  };

  const tabs: Tab[] = ['Students', 'Wardens', 'Guards', 'Parents', 'Invites'];

  return (
    <div className="space-y-6 page-enter h-[calc(100vh-100px)] flex flex-col max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 flex-shrink-0">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
            <Sparkles size={12} className="text-fuchsia-500" /> Access Control
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            User <span className="text-gradient">Management</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">Manage access across all roles. New users join through phone-number invites.</p>
        </div>
        <button
          onClick={() => { setCreatedInvite(null); setShowAddUser(true); }}
          className="btn btn-primary h-11 px-5 text-sm self-start sm:self-auto"
        >
          <Plus size={16} /> Invite User
        </button>
      </div>

      <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] flex flex-col flex-1 min-h-0">
        <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent z-10" />

        {/* Header/Tabs */}
        <div className="p-4 border-b border-border/70 flex flex-col lg:flex-row justify-between gap-4 flex-shrink-0">
          <div className="flex gap-1.5 p-1 rounded-2xl bg-bg-muted/70 w-fit max-w-full overflow-x-auto hide-scrollbar">
             {tabs.map(t => (
               <button
                 key={t}
                 onClick={() => setTab(t)}
                 className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-extrabold transition-all duration-200 whitespace-nowrap flex items-center gap-1.5 ${
                   tab === t
                     ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_18px_-8px_rgba(99,102,241,0.8)]'
                     : 'text-text-secondary hover:bg-white hover:text-text-primary'
                 }`}
               >
                 {t}
                 {t !== 'Invites' && (
                   <span className={`text-[10px] px-1.5 py-px rounded-full tabular-nums ${tab === t ? 'bg-white/20 text-white' : 'bg-white text-text-muted'}`}>{roleCounts[t]}</span>
                 )}
                 {t === 'Invites' && invites.length > 0 && (
                   <span className={`text-[10px] px-1.5 py-px rounded-full tabular-nums ${tab === t ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'}`}>{invites.length}</span>
                 )}
               </button>
             ))}
          </div>

          <div className="relative max-w-xs w-full lg:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder={tab === 'Invites' ? 'Search invites...' : 'Search name, USN, phone...'}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 text-sm font-medium border border-border/80 rounded-xl bg-white/85 focus:border-brand-400 focus:outline-none focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {tab !== 'Invites' ? (
            usersLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton h-14 rounded-2xl" />)}
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center py-20 text-center gap-3 px-6">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-400 to-pink-600 text-white flex items-center justify-center shadow-[0_12px_24px_-10px_rgba(244,63,94,0.75)]">
                  <AlertTriangle size={24} />
                </div>
                <p className="font-extrabold font-sora text-text-primary">Could not load users</p>
                <p className="text-sm text-text-muted max-w-sm">{loadError}</p>
              </div>
            ) : (
              <table className="data-table">
                <thead className="sticky top-0 bg-white/95 backdrop-blur z-10">
                  <tr>
                    <th className="!cursor-default">Name</th>
                    {tab === 'Students' && <th className="!cursor-default">USN</th>}
                    <th className="!cursor-default">Hostel</th>
                    {tab === 'Students' && <th className="!cursor-default">Room</th>}
                    <th className="!cursor-default">Phone</th>
                    {tab === 'Students' && <th className="!cursor-default">Parent Contact</th>}
                    <th className="!cursor-default">Status</th>
                    <th className="text-right !cursor-default">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u, idx) => {
                    const busy = busyId === u.uid;
                    const grad = AVATAR_GRADS[idx % AVATAR_GRADS.length];
                    return (
                      <tr key={u.uid}>
                        <td>
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center font-extrabold text-[11px] shadow-[0_8px_16px_-8px_rgba(99,102,241,0.7)] flex-shrink-0`}>
                              {(u.name || 'U').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-extrabold text-text-primary text-[13.5px] truncate">{u.name || 'Unnamed user'}</div>
                              {!u.profileComplete && (
                                <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-amber-600">Profile incomplete</div>
                              )}
                            </div>
                          </div>
                        </td>
                        {tab === 'Students' && <td className="font-mono text-[12px] font-semibold text-text-secondary">{u.usn || '—'}</td>}
                        <td className="text-[12.5px] font-semibold text-text-secondary">{u.hostel || '—'}</td>
                        {tab === 'Students' && (
                          <td>
                            <span className="inline-flex items-center text-[12px] font-bold text-text-primary bg-bg-muted/70 px-2 py-0.5 rounded-lg">{u.room || '—'}</span>
                          </td>
                        )}
                        <td className="font-mono text-[12px] font-semibold text-text-secondary whitespace-nowrap">{formatPhoneDisplay(u.phone)}</td>
                        {tab === 'Students' && (
                          <td className="text-[12px] font-semibold text-text-secondary">
                            {u.parentPhone ? formatPhoneDisplay(u.parentPhone) : (u.parentEmail || '—')}
                          </td>
                        )}
                        <td>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9.5px] font-extrabold uppercase tracking-[0.08em] border ${u.suspended ? 'bg-rose-50 text-rose-700 border-rose-200/80' : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${u.suspended ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                            {u.suspended ? 'Suspended' : 'Active'}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openEdit(u)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-extrabold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200/60 transition-colors"
                            >
                              <Pencil size={12} /> Edit
                            </button>
                            {u.suspended ? (
                              <button
                                onClick={() => handleToggleSuspend(u)}
                                disabled={busy}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-extrabold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/60 transition-colors disabled:opacity-50"
                              >
                                {busy ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />} Reactivate
                              </button>
                            ) : (
                              <button
                                onClick={() => handleToggleSuspend(u)}
                                disabled={busy}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/60 transition-colors disabled:opacity-50"
                              >
                                {busy ? <Loader2 size={12} className="animate-spin" /> : <ShieldOff size={12} />} Suspend
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="!py-16 text-center">
                        <div className="w-12 h-12 rounded-2xl icon-orb mx-auto mb-3">
                          <UsersIcon size={20} />
                        </div>
                        <p className="font-extrabold font-sora text-text-primary">
                          {search ? 'No users match your search' : `No ${tab.toLowerCase()} yet`}
                        </p>
                        <p className="text-sm text-text-muted mt-1.5">
                          {search ? 'Try a different search term.' : 'Use “Invite User” to add someone to this role.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )
          ) : invitesLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map(i => <div key={i} className="skeleton h-20 rounded-2xl" />)}
            </div>
          ) : filteredInvites.length === 0 ? (
            <div className="text-center py-16 px-6">
              <div className="w-14 h-14 rounded-2xl icon-orb mx-auto mb-4">
                <UserPlus size={24} />
              </div>
              <p className="font-extrabold font-sora text-text-primary">No pending invites</p>
              <p className="text-sm text-text-muted mt-1.5 max-w-md mx-auto leading-relaxed">
                Invite staff (wardens, guards, admins) or pre-register students by phone number. They select their role on first sign-in with OTP.
              </p>
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-2.5 rounded-2xl bg-sky-50/80 border border-sky-200/70 px-4 py-3 text-xs font-semibold text-sky-800 leading-relaxed">
                <Info size={15} className="mt-0.5 flex-shrink-0" />
                Invites are consumed automatically the first time the invitee signs in with this phone number and role. Share the sign-in instructions below.
              </div>
              {filteredInvites.map(invite => {
                const busy = busyId === invite.phone;
                const msg = buildInviteMessage(invite, window.location.origin);
                return (
                  <div key={invite.phone} className="relative overflow-hidden rounded-[22px] bg-white/90 border border-border/80 p-4 shadow-[0_12px_30px_-22px_rgba(76,29,149,0.35)] flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center flex-shrink-0 shadow-[0_10px_20px_-10px_rgba(245,158,11,0.8)]">
                      <Mail size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold font-sora text-text-primary text-[15px]">{invite.name || 'Invitee'}</span>
                        <span className="bg-violet-50 text-violet-700 border border-violet-200/70 px-2.5 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-[0.08em]">{invite.role}</span>
                        {invite.hostel && <span className="text-[11.5px] font-semibold text-text-muted">{invite.hostel}</span>}
                      </div>
                      <p className="font-mono text-[12.5px] font-semibold text-text-secondary mt-1">{formatPhoneDisplay(invite.phone)}</p>
                      {invite.createdAt && (
                        <p className="text-[11px] font-semibold text-text-muted mt-0.5">Created {format(invite.createdAt, 'MMM d, yyyy · h:mm a')}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => copyInviteMessage(invite)} className="btn btn-secondary h-9 px-3 text-xs gap-1.5">
                        {inviteCopied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />} Copy Message
                      </button>
                      <a
                        href={`https://wa.me/${invite.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary h-9 px-3 text-xs gap-1.5"
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </a>
                      <button
                        onClick={() => handleRevokeInvite(invite)}
                        disabled={busy}
                        className="btn btn-danger-outline h-9 px-3 text-xs gap-1.5 disabled:opacity-50"
                      >
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Revoke
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Invite User Panel ── */}
      <SidePanel open={showAddUser} onClose={closeAddPanel} title="Invite New User">
        {createdInvite ? (
          <div className="p-6 space-y-5">
            <div className="relative w-[64px] h-[64px] mx-auto">
              <div className="absolute inset-0 rounded-[22px] bg-emerald-400/40 blur-xl" />
              <div className="relative w-full h-full rounded-[22px] bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 text-white flex items-center justify-center shadow-[0_16px_32px_-12px_rgba(16,185,129,0.8)] ring-1 ring-white/40">
                <Check size={30} />
              </div>
            </div>
            <div className="text-center">
              <h3 className="font-extrabold font-sora text-text-primary text-lg tracking-tight">Invite Created</h3>
              <p className="text-[13px] text-text-secondary mt-1.5 leading-relaxed">
                {createdInvite.name || 'The invitee'} ({formatPhoneDisplay(createdInvite.phone)}) can now sign in as <span className="font-bold capitalize text-text-primary">{createdInvite.role}</span> using this phone number.
              </p>
            </div>
            <div className="bg-bg-muted/60 border border-border/70 rounded-2xl p-4 text-xs text-text-secondary leading-relaxed font-medium">
              {buildInviteMessage(createdInvite, window.location.origin)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => copyInviteMessage(createdInvite)} className="btn btn-secondary h-10 text-sm gap-2">
                {inviteCopied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />} Copy Message
              </button>
              <a
                href={`https://wa.me/${createdInvite.phone.replace(/\D/g, '')}?text=${encodeURIComponent(buildInviteMessage(createdInvite, window.location.origin))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary h-10 text-sm gap-2"
              >
                <MessageCircle size={15} /> WhatsApp
              </a>
            </div>
            <button
              onClick={() => { setCreatedInvite(null); setInviteForm(emptyInviteForm); }}
              className="btn btn-ghost w-full h-10 text-sm"
            >
              Invite Another User
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreateInvite} className="p-6 space-y-5">
            <div className="float-label-group">
              <select
                value={inviteForm.role}
                onChange={e => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
                className="appearance-none"
              >
                <option value="student">Student</option>
                <option value="warden">Warden</option>
                <option value="guard">Security Guard</option>
                <option value="admin">Admin</option>
                <option value="parent">Parent</option>
              </select>
              <label>User Role</label>
            </div>

            <div className="float-label-group">
              <input
                type="text"
                value={inviteForm.name}
                onChange={e => setInviteForm({ ...inviteForm, name: e.target.value })}
                placeholder=" "
                required
              />
              <label>Full Name</label>
            </div>

            <div className="float-label-group">
              <input
                type="tel"
                value={inviteForm.phone}
                onChange={e => setInviteForm({ ...inviteForm, phone: e.target.value })}
                placeholder=" "
                inputMode="numeric"
                required
              />
              <label>Mobile Number (10 digits)</label>
            </div>

            {inviteForm.role === 'student' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="float-label-group">
                  <input
                    type="text"
                    value={inviteForm.usn}
                    onChange={e => setInviteForm({ ...inviteForm, usn: e.target.value.toUpperCase() })}
                    placeholder=" "
                  />
                  <label>USN</label>
                </div>
                <div className="float-label-group">
                  <input
                    type="text"
                    value={inviteForm.room}
                    onChange={e => setInviteForm({ ...inviteForm, room: e.target.value })}
                    placeholder=" "
                  />
                  <label>Room</label>
                </div>
              </div>
            )}

            {(inviteForm.role === 'student' || inviteForm.role === 'warden' || inviteForm.role === 'guard') && (
              <div className="float-label-group">
                <input
                  type="text"
                  list="hostel-options"
                  value={inviteForm.hostel}
                  onChange={e => setInviteForm({ ...inviteForm, hostel: e.target.value })}
                  placeholder=" "
                />
                <label>Hostel Assignment</label>
                <datalist id="hostel-options">
                  {hostelOptions.map(h => <option key={h} value={h} />)}
                </datalist>
              </div>
            )}

            <div className="text-xs text-text-secondary bg-bg-muted/60 border border-border/70 rounded-2xl px-4 py-3 leading-relaxed">
              The invite is stored under <span className="font-mono font-bold text-text-primary">{inviteForm.phone ? `+91${inviteForm.phone.replace(/\D/g, '').slice(-10)}` : 'the phone number'}</span> and is consumed on first sign-in.
            </div>

            <button type="submit" disabled={inviting} className="btn btn-primary w-full h-12 text-[15px] gap-2">
              {inviting ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
              {inviting ? 'Creating Invite…' : 'Create Invite'}
            </button>
          </form>
        )}
      </SidePanel>

      {/* ── Edit User Panel ── */}
      <SidePanel open={!!editUser} onClose={() => setEditUser(null)} title="Edit User">
        {editUser && (
          <div className="p-6 space-y-5">
            <div className="relative overflow-hidden rounded-[20px] bg-gradient-ink text-white p-4">
              <div className="pointer-events-none absolute -top-12 -right-8 h-32 w-32 rounded-full bg-fuchsia-500/40 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-indigo-500/40 blur-2xl" />
              <p className="relative font-extrabold font-sora text-[15px] tracking-tight">{editUser.name || 'Unnamed user'}</p>
              <p className="relative text-[11.5px] text-indigo-100/70 mt-0.5 font-mono">
                {editUser.phone || '—'} · <span className="capitalize">{editUser.role}</span>
              </p>
            </div>

            <div className="float-label-group">
              <input
                type="text"
                value={editForm.name}
                onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                placeholder=" "
              />
              <label>Full Name</label>
            </div>

            {editUser.role === 'student' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="float-label-group">
                  <input
                    type="text"
                    value={editForm.usn}
                    onChange={e => setEditForm({ ...editForm, usn: e.target.value.toUpperCase() })}
                    placeholder=" "
                  />
                  <label>USN</label>
                </div>
                <div className="float-label-group">
                  <input
                    type="text"
                    value={editForm.room}
                    onChange={e => setEditForm({ ...editForm, room: e.target.value })}
                    placeholder=" "
                  />
                  <label>Room</label>
                </div>
              </div>
            )}

            <div className="float-label-group">
              <input
                type="text"
                list="hostel-options-edit"
                value={editForm.hostel}
                onChange={e => setEditForm({ ...editForm, hostel: e.target.value })}
                placeholder=" "
              />
              <label>Hostel</label>
              <datalist id="hostel-options-edit">
                {hostelOptions.map(h => <option key={h} value={h} />)}
              </datalist>
            </div>

            <button
              onClick={handleSaveEdit}
              disabled={savingEdit}
              className="btn btn-primary w-full h-11 text-sm gap-2"
            >
              {savingEdit ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {savingEdit ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        )}
      </SidePanel>
    </div>
  );
};

export default AdminUsersPage;
