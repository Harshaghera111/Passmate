import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: { value: number; label: string };
  color?: 'blue' | 'green' | 'red' | 'amber' | 'purple';
  onClick?: () => void;
  hint?: string;
}

const COLOR_MAP = {
  blue: {
    orb: 'from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_12px_26px_-10px_rgba(99,102,241,0.75)]',
    wash: 'from-indigo-500/10 via-violet-500/5 to-transparent',
    badge: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    bar: 'from-indigo-500 to-violet-500',
  },
  green: {
    orb: 'from-emerald-400 via-teal-500 to-cyan-500 shadow-[0_12px_26px_-10px_rgba(16,185,129,0.75)]',
    wash: 'from-emerald-500/10 via-teal-500/5 to-transparent',
    badge: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    bar: 'from-emerald-400 to-teal-500',
  },
  red: {
    orb: 'from-rose-400 via-pink-500 to-red-500 shadow-[0_12px_26px_-10px_rgba(244,63,94,0.75)]',
    wash: 'from-rose-500/10 via-pink-500/5 to-transparent',
    badge: 'text-rose-600 bg-rose-50 border-rose-100',
    bar: 'from-rose-400 to-pink-500',
  },
  amber: {
    orb: 'from-amber-400 via-orange-500 to-rose-500 shadow-[0_12px_26px_-10px_rgba(245,158,11,0.75)]',
    wash: 'from-amber-500/10 via-orange-500/5 to-transparent',
    badge: 'text-amber-600 bg-amber-50 border-amber-100',
    bar: 'from-amber-400 to-orange-500',
  },
  purple: {
    orb: 'from-violet-500 via-purple-500 to-fuchsia-500 shadow-[0_12px_26px_-10px_rgba(139,92,246,0.75)]',
    wash: 'from-violet-500/10 via-fuchsia-500/5 to-transparent',
    badge: 'text-violet-600 bg-violet-50 border-violet-100',
    bar: 'from-violet-500 to-fuchsia-500',
  },
};

const StatCard: React.FC<StatCardProps> = ({ label, value, icon, trend, color = 'blue', onClick, hint }) => {
  const c = COLOR_MAP[color];
  const TrendIcon = trend ? (trend.value > 0 ? TrendingUp : trend.value < 0 ? TrendingDown : Minus) : null;
  const trendColor = trend ? (trend.value > 0 ? 'text-emerald-600' : trend.value < 0 ? 'text-rose-600' : 'text-text-muted') : '';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className={[
        'group relative overflow-hidden rounded-[22px] bg-white/85 backdrop-blur-xl border border-border/80 p-5',
        'shadow-[0_1px_2px_rgba(20,17,43,0.04),0_10px_30px_-16px_rgba(76,29,149,0.28)]',
        'transition-all duration-300',
        onClick ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[0_24px_48px_-20px_rgba(76,29,149,0.38)] hover:border-brand-200' : '',
      ].join(' ')}
    >
      {/* Colored wash */}
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.wash} opacity-80`} />
      {/* Top accent bar that grows on hover */}
      <div className={`pointer-events-none absolute inset-x-6 top-0 h-[2.5px] rounded-full bg-gradient-to-r ${c.bar} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted mb-2">{label}</p>
          <p className="text-[32px] font-extrabold font-sora text-text-primary leading-none tracking-tight tabular-nums">{value}</p>
          {trend && TrendIcon && (
            <div className={`inline-flex items-center gap-1 mt-3 px-2 py-0.5 rounded-full border text-[11px] font-bold ${c.badge}`}>
              <TrendIcon size={12} />
              <span className={trendColor}>{Math.abs(trend.value)}%</span>
              <span className="text-text-muted font-semibold">{trend.label}</span>
            </div>
          )}
          {hint && !trend && (
            <p className="mt-2.5 text-[11.5px] font-medium text-text-muted">{hint}</p>
          )}
        </div>
        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${c.orb} text-white flex items-center justify-center flex-shrink-0 ring-1 ring-white/30 transition-transform duration-300 group-hover:scale-105 group-hover:rotate-[-4deg]`}>
          {icon}
        </div>
      </div>
    </div>
  );
};

export default StatCard;
