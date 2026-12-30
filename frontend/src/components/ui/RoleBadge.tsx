import React from 'react';

type Role = 'student' | 'warden' | 'guard' | 'admin' | 'parent';

const CONFIG: Record<Role, { label: string; bg: string; text: string; ring: string }> = {
  student: { label: 'Student', bg: 'bg-sky-50', text: 'text-sky-700', ring: 'ring-sky-200/70' },
  warden: { label: 'Warden', bg: 'bg-violet-50', text: 'text-violet-700', ring: 'ring-violet-200/70' },
  guard: { label: 'Guard', bg: 'bg-amber-50', text: 'text-amber-700', ring: 'ring-amber-200/70' },
  admin: { label: 'Admin', bg: 'bg-rose-50', text: 'text-rose-700', ring: 'ring-rose-200/70' },
  parent: { label: 'Parent', bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-200/70' },
};

interface RoleBadgeProps { role: Role | string; }

const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
  const key = (role || '').toLowerCase() as Role;
  const c = CONFIG[key] ?? {
    label: role ? role.charAt(0).toUpperCase() + role.slice(1) : 'System',
    bg: 'bg-gray-100',
    text: 'text-gray-600',
    ring: 'ring-gray-200/70',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10.5px] font-extrabold uppercase tracking-[0.08em] ring-1 ${c.bg} ${c.text} ${c.ring}`}>
      {c.label}
    </span>
  );
};

export default RoleBadge;
