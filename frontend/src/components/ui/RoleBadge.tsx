import React from 'react';

type Role = 'student' | 'warden' | 'guard' | 'admin' | 'parent';

const CONFIG: Record<Role, { label: string; bg: string; text: string }> = {
  student: { label: 'Student', bg: 'bg-blue-50', text: 'text-blue-700' },
  warden: { label: 'Warden', bg: 'bg-purple-50', text: 'text-purple-700' },
  guard: { label: 'Guard', bg: 'bg-amber-50', text: 'text-amber-700' },
  admin: { label: 'Admin', bg: 'bg-red-50', text: 'text-red-700' },
  parent: { label: 'Parent', bg: 'bg-emerald-50', text: 'text-emerald-700' },
};

interface RoleBadgeProps { role: Role | string; }

const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
  const key = (role || '').toLowerCase() as Role;
  const c = CONFIG[key] ?? {
    label: role ? role.charAt(0).toUpperCase() + role.slice(1) : 'System',
    bg: 'bg-gray-100',
    text: 'text-gray-600',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-badge text-xs font-semibold ${c.bg} ${c.text}`}>
      {c.label}
    </span>
  );
};

export default RoleBadge;
