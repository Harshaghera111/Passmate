import React from 'react';
import { CheckCircle2, XCircle, Clock, Zap, AlertCircle } from 'lucide-react';
import type { PassStatus } from '../../data/mockData';

interface StatusPillProps {
  status: PassStatus | 'parent_pending' | 'parent_approved' | 'parent_rejected';
  size?: 'sm' | 'md';
  pulse?: boolean;
}

const CONFIG = {
  approved: {
    label: 'Approved',
    icon: CheckCircle2,
    bg: 'bg-emerald-50/90',
    text: 'text-emerald-700',
    border: 'border-emerald-200/80',
    dot: 'bg-emerald-500',
    glow: 'shadow-[0_4px_12px_-4px_rgba(16,185,129,0.5)]',
  },
  rejected: {
    label: 'Rejected',
    icon: XCircle,
    bg: 'bg-rose-50/90',
    text: 'text-rose-700',
    border: 'border-rose-200/80',
    dot: 'bg-rose-500',
    glow: 'shadow-[0_4px_12px_-4px_rgba(244,63,94,0.5)]',
  },
  pending: {
    label: 'Pending',
    icon: Clock,
    bg: 'bg-amber-50/90',
    text: 'text-amber-700',
    border: 'border-amber-200/80',
    dot: 'bg-amber-500',
    glow: 'shadow-[0_4px_12px_-4px_rgba(245,158,11,0.5)]',
  },
  expired: {
    label: 'Expired',
    icon: AlertCircle,
    bg: 'bg-slate-50/90',
    text: 'text-slate-600',
    border: 'border-slate-200/80',
    dot: 'bg-slate-400',
    glow: 'shadow-none',
  },
  active: {
    label: 'Active',
    icon: Zap,
    bg: 'bg-indigo-50/90',
    text: 'text-indigo-700',
    border: 'border-indigo-200/80',
    dot: 'bg-indigo-500',
    glow: 'shadow-[0_4px_12px_-4px_rgba(99,102,241,0.55)]',
  },
  returned: {
    label: 'Returned',
    icon: CheckCircle2,
    bg: 'bg-teal-50/90',
    text: 'text-teal-700',
    border: 'border-teal-200/80',
    dot: 'bg-teal-500',
    glow: 'shadow-none',
  },
  parent_pending: {
    label: 'Parent Pending',
    icon: Clock,
    bg: 'bg-amber-50/90',
    text: 'text-amber-700',
    border: 'border-amber-200/80',
    dot: 'bg-amber-500',
    glow: 'shadow-[0_4px_12px_-4px_rgba(245,158,11,0.5)]',
  },
  parent_approved: {
    label: 'Parent ✓',
    icon: CheckCircle2,
    bg: 'bg-emerald-50/90',
    text: 'text-emerald-700',
    border: 'border-emerald-200/80',
    dot: 'bg-emerald-500',
    glow: 'shadow-none',
  },
  parent_rejected: {
    label: 'Parent ✗',
    icon: XCircle,
    bg: 'bg-rose-50/90',
    text: 'text-rose-700',
    border: 'border-rose-200/80',
    dot: 'bg-rose-500',
    glow: 'shadow-none',
  },
};

const StatusPill: React.FC<StatusPillProps> = ({ status, size = 'md', pulse }) => {
  const config = CONFIG[status] || CONFIG.pending;
  const Icon = config.icon;
  const isPending = status === 'pending' || status === 'parent_pending';
  const shouldPulse = pulse ?? isPending;

  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border font-bold tracking-tight whitespace-nowrap backdrop-blur-sm',
        config.bg, config.text, config.border, config.glow,
        size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1',
        shouldPulse ? 'status-pending' : '',
      ].join(' ')}
    >
      <span className="relative flex h-1.5 w-1.5">
        {shouldPulse && <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping ${config.dot}`} />}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${config.dot}`} />
      </span>
      <Icon size={size === 'sm' ? 11 : 12} strokeWidth={2.6} />
      {config.label}
    </span>
  );
};

export default StatusPill;
