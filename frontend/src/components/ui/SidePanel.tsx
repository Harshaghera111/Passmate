import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: string;
  children: React.ReactNode;
}

const SidePanel: React.FC<SidePanelProps> = ({ open, onClose, title, width = 'w-[500px]', children }) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    if (open) document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="flex-1 bg-ink-900/45 backdrop-blur-[3px]"
        onClick={onClose}
        style={{ animation: 'fadeIn 0.2s ease' }}
      />
      {/* Panel */}
      <div className={`${width} max-w-full relative bg-white/95 backdrop-blur-2xl shadow-[0_30px_80px_-20px_rgba(20,17,43,0.5)] h-full flex flex-col panel-enter sm:rounded-l-[28px] overflow-hidden border-l border-white/60`}>
        {/* Aurora accent inside panel */}
        <div className="pointer-events-none absolute -top-24 -right-20 h-56 w-56 rounded-full bg-fuchsia-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-indigo-400/15 blur-3xl" />
        {/* Header */}
        <div className="relative flex items-center justify-between px-6 py-5 border-b border-border/80 flex-shrink-0">
          <div className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/80 to-transparent" />
          <h2 className="text-[17px] font-extrabold font-sora text-text-primary tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close panel"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-bg-muted/70 hover:bg-rose-50 hover:text-rose-600 transition-colors text-text-secondary"
          >
            <X size={18} />
          </button>
        </div>
        {/* Content */}
        <div className="relative flex-1 overflow-y-auto">{children}</div>
      </div>

      <style>{`@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
    </div>
  );
};

export default SidePanel;
