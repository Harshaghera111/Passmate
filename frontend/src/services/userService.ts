// userService.ts — Firestore-backed user management, invites, settings and audit logs
// Used by Admin and Warden dashboards so every screen works on the
// Firestore-only deployment (no legacy SQL dependency).
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { writeAuditLog } from './passService';
import type { UserRole } from './authService';

// ─── Users ────────────────────────────────────────────────────────────────────

export interface UserRecord {
  uid: string;
  phone?: string;
  role: UserRole;
  isDemo?: boolean;
  name?: string;
  usn?: string;
  room?: string;
  hostel?: string;
  parentEmail?: string;
  parentPhone?: string;
  profileComplete?: boolean;
  suspended?: boolean;
  branch?: string;
  year?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

function toDate(v: any): Date | undefined {
  if (!v) return undefined;
  if (typeof v.toDate === 'function') return v.toDate();
  const d = new Date(v);
  return isNaN(d.getTime()) ? undefined : d;
}

function mapUser(id: string, data: any): UserRecord {
  return {
    uid: id,
    ...data,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  } as UserRecord;
}

/** Fetch all users once (admin) or scoped students (warden). */
export async function fetchUsers(opts?: {
  role?: UserRole;
  hostel?: string;
}): Promise<UserRecord[]> {
  const constraints: any[] = [];
  if (opts?.role) constraints.push(where('role', '==', opts.role));
  if (opts?.hostel) constraints.push(where('hostel', '==', opts.hostel));
  const snap = await getDocs(query(collection(db, 'users'), ...constraints));
  return snap.docs
    .map((d) => mapUser(d.id, d.data()))
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
}

/** Real-time subscription to users with optional role/hostel filters. */
export function subscribeUsers(
  onChange: (users: UserRecord[]) => void,
  opts?: { role?: UserRole; hostel?: string },
  onError?: (err: Error) => void
): () => void {
  const constraints: any[] = [];
  if (opts?.role) constraints.push(where('role', '==', opts.role));
  if (opts?.hostel) constraints.push(where('hostel', '==', opts.hostel));
  const q = query(collection(db, 'users'), ...constraints);
  return onSnapshot(
    q,
    (snap) => {
      const users = snap.docs
        .map((d) => mapUser(d.id, d.data()))
        .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
      onChange(users);
    },
    (err) => {
      console.error('[userService] subscribeUsers error:', err);
      onError?.(new Error('Failed to load users.'));
    }
  );
}

/** Update editable profile fields of a user (admin only per rules). */
export async function updateUserProfile(
  uid: string,
  data: { name?: string; usn?: string; room?: string; hostel?: string },
  actor: { uid: string; name?: string }
): Promise<void> {
  const update: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (data.name !== undefined) update.name = data.name.trim();
  if (data.usn !== undefined) update.usn = data.usn.trim() || null;
  if (data.room !== undefined) update.room = data.room.trim() || null;
  if (data.hostel !== undefined) update.hostel = data.hostel || null;

  await updateDoc(doc(db, 'users', uid), update);
  await writeAuditLog('user_updated', uid, actor.uid, 'admin', {
    actorName: actor.name ?? 'Admin',
    fields: Object.keys(update).filter((k) => k !== 'updatedAt'),
  });
}

/** Suspend or reactivate a user's access (admin only per rules). */
export async function setUserSuspended(
  uid: string,
  suspended: boolean,
  actor: { uid: string; name?: string },
  meta?: { studentName?: string; hostelId?: string | null }
): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    suspended,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(
    suspended ? 'student_suspended' : 'student_reactivated',
    uid,
    actor.uid,
    'admin',
    {
      actorName: actor.name ?? 'Admin',
      hostelId: meta?.hostelId ?? null,
      studentName: meta?.studentName ?? null,
    }
  );
}

// ─── Invites ──────────────────────────────────────────────────────────────────

export interface InviteRecord {
  phone: string;
  role: UserRole;
  name?: string | null;
  usn?: string | null;
  room?: string | null;
  hostel?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
}

function mapInvite(id: string, data: any): InviteRecord {
  return { phone: id, ...data, createdAt: toDate(data.createdAt) } as InviteRecord;
}

export function normalizePhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+91${digits.slice(-10)}`;
}

export function formatPhoneDisplay(e164?: string | null): string {
  if (!e164) return '—';
  const digits = e164.replace(/\D/g, '');
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  return local.length === 10 ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : e164;
}

/**
 * Create (or replace) an onboarding invite keyed by the user's E.164 phone.
 * The invite is consumed automatically the first time that phone signs in
 * with OTP and selects the matching role.
 */
export async function createInvite(
  data: { phone: string; role: UserRole; name?: string; usn?: string; room?: string; hostel?: string },
  actor: { uid: string; name?: string }
): Promise<InviteRecord> {
  const phone = normalizePhoneE164(data.phone);
  const invite = {
    phone,
    role: data.role,
    name: data.name?.trim() || null,
    usn: data.usn?.trim() || null,
    room: data.room?.trim() || null,
    hostel: data.hostel || null,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'invites', phone), invite);
  await writeAuditLog('user_invited', phone, actor.uid, 'admin', {
    actorName: actor.name ?? 'Admin',
    role: data.role,
    inviteeName: data.name ?? null,
  });
  return { ...invite, createdAt: new Date() } as InviteRecord;
}

export function subscribeInvites(
  onChange: (invites: InviteRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => mapInvite(d.id, d.data())));
    },
    (err) => {
      // A missing index should not break the user management page
      console.error('[userService] subscribeInvites error:', err);
      onError?.(new Error('Failed to load invitations.'));
    }
  );
}

export async function revokeInvite(
  phone: string,
  actor: { uid: string; name?: string }
): Promise<void> {
  await deleteDoc(doc(db, 'invites', phone));
  await writeAuditLog('user_invite_revoked', phone, actor.uid, 'admin', {
    actorName: actor.name ?? 'Admin',
  });
}

/** Message the admin can send to the invitee (WhatsApp / SMS). */
export function buildInviteMessage(invite: InviteRecord, origin: string): string {
  const roleLabel = invite.role.charAt(0).toUpperCase() + invite.role.slice(1);
  const namePart = invite.name ? ` ${invite.name}` : '';
  return (
    `Hi${namePart}, you have been invited to PassMate as a ${roleLabel}. ` +
    `Sign in at ${origin}/login with your mobile number ${invite.phone} using the OTP you receive.`
  );
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export interface AppSettings {
  maxPassDurationHours: number;
  maxPassesPerMonth: number;
  curfewTime: string;
  gateOpenTime: string;
  parentApprovalTimeoutHours: number;
  qrBufferMinutes: number;
  strictMode: boolean;
  lateReturnThreshold: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  maxPassDurationHours: 24,
  maxPassesPerMonth: 4,
  curfewTime: '21:00',
  gateOpenTime: '05:30',
  parentApprovalTimeoutHours: 12,
  qrBufferMinutes: 30,
  strictMode: true,
  lateReturnThreshold: 3,
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'general'));
    if (!snap.exists()) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) };
  } catch (err) {
    console.warn('[userService] getSettings failed, using defaults:', err);
    return { ...DEFAULT_SETTINGS };
  }
}

export function subscribeSettings(
  onChange: (settings: AppSettings) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'general'),
    (snap) => {
      onChange(snap.exists() ? { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) } : { ...DEFAULT_SETTINGS });
    },
    (err) => {
      console.warn('[userService] subscribeSettings error:', err);
      onError?.(new Error('Failed to load settings.'));
    }
  );
}

export async function saveSettings(
  settings: AppSettings,
  actor: { uid: string; name?: string }
): Promise<void> {
  await setDoc(doc(db, 'settings', 'general'), {
    ...settings,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await writeAuditLog('settings_updated', 'settings/general', actor.uid, 'admin', {
    actorName: actor.name ?? 'Admin',
    settings,
  });
}

// ─── Audit logs ───────────────────────────────────────────────────────────────

export interface AuditLogRecord {
  id: string;
  action: string;
  actorId?: string;
  actorRole?: string;
  actorName?: string;
  passId?: string;
  hostelId?: string | null;
  timestamp?: Date;
  meta?: Record<string, unknown>;
  // Legacy SQL-shaped fields (in case older entries exist)
  actor_name?: string;
  entity_id?: string;
  created_at?: string;
  role?: string;
}

export function mapAuditLog(id: string, data: any): AuditLogRecord {
  return {
    id,
    ...data,
    actorName: data.actorName || data.actor_name || data.meta?.actorName || undefined,
    timestamp: toDate(data.timestamp) ?? toDate(data.created_at),
    passId: data.passId || data.entity_id || undefined,
  } as AuditLogRecord;
}

export function subscribeAuditLogs(
  onChange: (logs: AuditLogRecord[]) => void,
  onError?: (err: Error) => void,
  max = 200
): () => void {
  const q = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(max));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => mapAuditLog(d.id, d.data()))),
    (err) => {
      console.error('[userService] subscribeAuditLogs error:', err);
      onError?.(new Error('Failed to load audit logs.'));
    }
  );
}
