// passUtils.ts — shared display/parsing helpers for passes & approvals

export const REASON_LABELS: Record<string, string> = {
  home_visit: 'Home Visit',
  medical: 'Medical',
  personal: 'Personal Work',
  event: 'College Event',
  emergency: 'Emergency',
  other: 'Other',
};

export function reasonLabel(reason?: string | null): string {
  if (!reason) return 'Gate Pass';
  return REASON_LABELS[reason] ?? reason.replace(/_/g, ' ');
}

export const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  parent_approved: 'Parent Approved',
  parent_rejected: 'Parent Rejected',
  approved: 'Approved',
  rejected: 'Rejected',
  active: 'Out of Campus',
  returned: 'Returned',
  expired: 'Expired',
};

export function statusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  return STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

/**
 * Extract a PassMate pass ID from whatever the QR code (or a pasted link) holds.
 * Supports:
 *  - `passmate:<passId>`            (the QR payload written on approval)
 *  - `.../student/pass/<passId>`    (a shared link)
 *  - `.../guard/verify/<passId>`    (a guard link)
 *  - `<passId>`                     (raw Firestore document id)
 */
export function parsePassQrPayload(raw: string): string {
  const value = raw.trim();
  if (!value) return '';

  const prefixed = value.match(/^passmate:(.+)$/i);
  if (prefixed) return prefixed[1].trim();

  const urlMatch = value.match(/\/(?:student\/pass|guard\/verify)\/([^/?#\s]+)/i);
  if (urlMatch) return decodeURIComponent(urlMatch[1]);

  const queryMatch = value.match(/[?&](?:id|passId)=([^&#\s]+)/i);
  if (queryMatch) return decodeURIComponent(queryMatch[1]);

  // Raw pass ID (Firestore auto-ids are alphanumeric, usually 20 chars)
  if (/^[A-Za-z0-9_-]{6,}$/.test(value)) return value;

  return value;
}

export interface ApprovalShareContext {
  passId: string;
  url: string;
  studentName?: string;
  reason?: string;
  reasonDetail?: string;
  outTime?: Date;
  expectedReturn?: Date;
}

export function buildApprovalMessage(ctx: ApprovalShareContext): string {
  const lines: string[] = [];
  lines.push(
    `${ctx.studentName || 'Your ward'} has requested a hostel gate pass in PassMate.`
  );
  if (ctx.reason || ctx.reasonDetail) {
    lines.push(`Reason: ${reasonLabel(ctx.reason)}${ctx.reasonDetail ? ` — ${ctx.reasonDetail}` : ''}`);
  }
  if (ctx.outTime) {
    lines.push(`Out: ${ctx.outTime.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`);
  }
  if (ctx.expectedReturn) {
    lines.push(`Expected return: ${ctx.expectedReturn.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`);
  }
  lines.push('');
  lines.push('Please review and approve or decline (no login required):');
  lines.push(ctx.url);
  lines.push('');
  lines.push('— PassMate, Hostel Gate Pass System');
  return lines.join('\n');
}

export function buildMailtoUrl(email: string, ctx: ApprovalShareContext): string {
  const subject = `Gate pass approval needed for ${ctx.studentName || 'your ward'}`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildApprovalMessage(ctx))}`;
}

export function buildWhatsAppUrl(phone10: string, ctx: ApprovalShareContext): string {
  const digits = phone10.replace(/\D/g, '').slice(-10);
  return `https://wa.me/91${digits}?text=${encodeURIComponent(buildApprovalMessage(ctx))}`;
}

/** Map a parentApproved value to a StatusPill status key. */
export function parentPillStatus(parentApproved: boolean | null | undefined): 'parent_pending' | 'parent_approved' | 'parent_rejected' {
  if (parentApproved === true) return 'parent_approved';
  if (parentApproved === false) return 'parent_rejected';
  return 'parent_pending';
}
