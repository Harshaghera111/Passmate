import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Search, Plus, Copy, Check, MessageCircle, Trash2, Loader2, ShieldOff,
  ShieldCheck, Pencil, UserPlus, AlertTriangle, Info,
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">User Management</h1>
          <p className="text-text-muted mt-1 text-sm">Manage access across all roles. New users join through phone-number invites.</p>
        </div>
        <button
          onClick={() => { setCreatedInvite(null); setShowAddUser(true); }}
          className="btn btn-primary shadow-sm"
        >
          <Plus size={16} /> Invite User
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-border shadow-sm flex flex-col flex-1 min-h-0">

        {/* Header/Tabs */}
        <div className="p-4 border-b border-border flex flex-col sm:flex-row justify-between gap-4 flex-shrink-0">
          <div className="flex gap-1 bg-bg-muted p-1 rounded-lg w-fit overflow-x-auto max-w-full">
             {tabs.map(t => (
               <button
                 key={t}
                 onClick={() => setTab(t)}
                 className={`px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${tab === t ? 'bg-white text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
               >
                 {t}
                 {t !== 'Invites' && <span className="text-[10px] bg-bg-base border border-border px-1.5 py-0.5 rounded">{roleCounts[t]}</span>}
                 {t === 'Invites' && invites.length > 0 && <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">{invites.length}</span>}
               </button>
             ))}
          </div>

          <div className="relative max-w-xs w-full">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder={tab === 'Invites' ? 'Search invites...' : 'Search name, USN, phone...'}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-input bg-white focus:border-accent-primary outline-none"
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {tab !== 'Invites' ? (
            usersLoading ? (
              <div className="flex items-center justify-center py-20 text-text-muted gap-2">
                <Loader2 className="animate-spin" size={22} /> Loading users…
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
                <AlertTriangle size={30} className="text-red-500" />
                <p className="font-semibold text-text-primary">Could not load users</p>
                <p className="text-sm text-text-muted max-w-sm">{loadError}</p>
              </div>
            ) : (
              <table className="data-table">
                <thead className="sticky top-0 bg-bg-muted z-10">
                  <tr>
                    <th>Name</th>
                    {tab === 'Students' && <th>USN</th>}
                    <th>Hostel</th>
                    {tab === 'Students' && <th>Room</th>}
                    <th>Phone</th>
                    {tab === 'Students' && <th>Parent Contact</th>}
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => {
                    const busy = busyId === u.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-bg-muted transition-colors">
                        <td>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 text-text-primary flex items-center justify-center font-bold text-xs shadow-sm">
                              {(u.name || 'U')[0].toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-text-primary">{u.name || 'Unnamed user'}</div>
                              {!u.profileComplete && (
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Profile incomplete</div>
                              )}
                            </div>
                          </div>
                        </td>
                        {tab === 'Students' && <td className="font-mono text-sm">{u.usn || '—'}</td>}
                        <td className="text-sm">{u.hostel || '—'}</td>
                        {tab === 'Students' && <td className="text-sm">{u.room || '—'}</td>}
                        <td className="font-mono text-sm text-text-secondary">{formatPhoneDisplay(u.phone)}</td>
                        {tab === 'Students' && (
                          <td className="text-xs text-text-secondary">
                            {u.parentPhone ? formatPhoneDisplay(u.parentPhone) : (u.parentEmail || '—')}
                          </td>
                        )}
                        <td>
                          <span className={`px-2 py-0.5 rounded-badge text-[10px] font-bold uppercase tracking-wider border ${u.suspended ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                            {u.suspended ? 'Suspended' : 'Active'}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openEdit(u)}
                            className="text-xs font-semibold text-accent-primary hover:underline inline-flex items-center gap-1"
                          >
                            <Pencil size={12} /> Edit
                          </button>
                          <span className="text-border">|</span>
                          {u.suspended ? (
                            <button
                              onClick={() => handleToggleSuspend(u)}
                              disabled={busy}
                              className="text-xs font-semibold text-emerald-600 hover:underline disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              {busy ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />} Reactivate
                            </button>
                          ) : (
                            <button
                              onClick={() => handleToggleSuspend(u)}
                              disabled={busy}
                              className="text-xs font-semibold text-red-500 hover:underline disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              {busy ? <Loader2 size={12} className="animate-spin" /> : <ShieldOff size={12} />} Suspend
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="text-center py-14">
                        <p className="font-semibold text-text-primary">
                          {search ? 'No users match your search' : `No ${tab.toLowerCase()} yet`}
                        </p>
                        <p className="text-sm text-text-muted mt-1">
                          {search ? 'Try a different search term.' : 'Use “Invite User” to add someone to this role.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )
          ) : invitesLoading ? (
            <div className="flex items-center justify-center py-20 text-text-muted gap-2">
              <Loader2 className="animate-spin" size={22} /> Loading invites…
            </div>
          ) : filteredInvites.length === 0 ? (
            <div className="text-center py-16 px-6">
              <div className="w-14 h-14 bg-blue-50 text-accent-primary rounded-full flex items-center justify-center mx-auto mb-3">
                <UserPlus size={24} />
              </div>
              <p className="font-semibold text-text-primary">No pending invites</p>
              <p className="text-sm text-text-muted mt-1 max-w-md mx-auto">
                Invite staff (wardens, guards, admins) or pre-register students by phone number. They select their role on first sign-in with OTP.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-800">
                <Info size={15} className="mt-0.5 flex-shrink-0" />
                Invites are consumed automatically the first time the invitee signs in with this phone number and role. Share the sign-in instructions below.
              </div>
              {filteredInvites.map(invite => {
                const busy = busyId === invite.phone;
                const msg = buildInviteMessage(invite, window.location.origin);
                return (
                  <div key={invite.phone} className="bg-bg-base border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-text-primary">{invite.name || 'Invitee'}</span>
                        <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-badge text-[10px] font-bold uppercase tracking-wider">{invite.role}</span>
                        {invite.hostel && <span className="text-xs text-text-muted">{invite.hostel}</span>}
                      </div>
                      <p className="font-mono text-sm text-text-secondary mt-1">{formatPhoneDisplay(invite.phone)}</p>
                      {invite.createdAt && (
                        <p className="text-xs text-text-muted mt-0.5">Created {format(invite.createdAt, 'MMM d, yyyy · h:mm a')}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => copyInviteMessage(invite)} className="btn btn-secondary h-9 px-3 text-xs gap-1.5 bg-white">
                        {inviteCopied ? <Check size={13} /> : <Copy size={13} />} Copy Message
                      </button>
                      <a
                        href={`https://wa.me/${invite.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary h-9 px-3 text-xs gap-1.5 bg-white"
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
            <div className="w-14 h-14 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto">
              <Check size={28} />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-text-primary text-lg">Invite Created</h3>
              <p className="text-sm text-text-muted mt-1">
                {createdInvite.name || 'The invitee'} ({formatPhoneDisplay(createdInvite.phone)}) can now sign in as <span className="font-semibold capitalize">{createdInvite.role}</span> using this phone number.
              </p>
            </div>
            <div className="bg-bg-muted border border-border rounded-xl p-4 text-xs text-text-secondary leading-relaxed">
              {buildInviteMessage(createdInvite, window.location.origin)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => copyInviteMessage(createdInvite)} className="btn btn-secondary h-10 text-sm gap-2">
                {inviteCopied ? <Check size={15} /> : <Copy size={15} />} Copy Message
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

            <div className="text-xs text-text-muted bg-bg-muted border border-border rounded-xl px-4 py-3 leading-relaxed">
              The invite is stored under <span className="font-mono">{inviteForm.phone ? `+91${inviteForm.phone.replace(/\D/g, '').slice(-10)}` : 'the phone number'}</span> and is consumed on first sign-in.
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
            <div className="bg-bg-muted border border-border rounded-xl p-4 text-sm">
              <p className="font-semibold text-text-primary">{editUser.name || 'Unnamed user'}</p>
              <p className="text-xs text-text-muted mt-0.5 font-mono">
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
