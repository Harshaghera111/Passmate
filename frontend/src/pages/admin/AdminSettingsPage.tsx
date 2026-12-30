import React, { useEffect, useState } from 'react';
import { Save, AlertTriangle, ShieldCheck, Loader2, RotateCcw, SlidersHorizontal, Timer, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import {
  getSettings, saveSettings, DEFAULT_SETTINGS, type AppSettings,
} from '../../services/userService';

const AdminSettingsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSettings().then((loaded) => {
      if (!cancelled) {
        setSettings(loaded);
        setIsLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) return;

    // Basic sanity validation before persisting
    if (!Number.isFinite(settings.maxPassDurationHours) || settings.maxPassDurationHours <= 0 || settings.maxPassDurationHours > 168) {
      toast.error('Max pass duration must be between 1 and 168 hours.');
      return;
    }
    if (!Number.isFinite(settings.maxPassesPerMonth) || settings.maxPassesPerMonth < 1) {
      toast.error('Max passes per month must be at least 1.');
      return;
    }
    if (!Number.isFinite(settings.lateReturnThreshold) || settings.lateReturnThreshold < 1) {
      toast.error('Late return threshold must be at least 1.');
      return;
    }

    setIsSaving(true);
    try {
      await saveSettings(settings, { uid: user.uid, name: user.name });
      toast.success('Configuration saved.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save settings. Check your admin permissions.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto page-enter flex flex-col items-center justify-center py-24 text-text-muted gap-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_14px_28px_-12px_rgba(99,102,241,0.8)] animate-pulse">
          <SlidersHorizontal size={22} className="text-white" />
        </div>
        <Loader2 className="animate-spin text-brand-600" size={20} />
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em]">Loading configuration…</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl mx-auto page-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 backdrop-blur border border-border/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-700 shadow-sm mb-2.5">
            <Sparkles size={12} className="text-fuchsia-500" /> Hostel Policy
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold font-sora text-text-primary tracking-[-0.03em] leading-tight">
            System <span className="text-gradient">Configuration</span>
          </h1>
          <p className="text-text-secondary mt-1.5 text-sm">Set global rules and automation logic for the gate pass system.</p>
        </div>
        <button type="submit" className="btn btn-primary h-11 px-5 text-sm self-start sm:self-auto" disabled={isSaving}>
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {isSaving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      <div className="space-y-5">

        {/* Pass Rules */}
        <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] p-5 sm:p-7">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-brand-400/70 to-transparent" />
          <h2 className="font-extrabold font-sora text-text-primary tracking-tight pb-4 mb-6 border-b border-border/70 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(99,102,241,0.8)]">
              <ShieldCheck size={15} />
            </span>
            Core Pass Rules
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
             <div className="float-label-group">
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={settings.maxPassDurationHours}
                  onChange={(e) => update('maxPassDurationHours', Number(e.target.value))}
                />
                <label>Maximum Pass Duration (Hours)</label>
             </div>
             <div className="float-label-group">
                <input
                  type="number"
                  min={1}
                  value={settings.maxPassesPerMonth}
                  onChange={(e) => update('maxPassesPerMonth', Number(e.target.value))}
                />
                <label>Max Passes Allowed Per Month</label>
             </div>
             <div className="float-label-group">
                <input
                  type="time"
                  value={settings.curfewTime}
                  onChange={(e) => update('curfewTime', e.target.value)}
                />
                <label>Hostel Curfew Time (Evening)</label>
             </div>
             <div className="float-label-group">
                <input
                  type="time"
                  value={settings.gateOpenTime}
                  onChange={(e) => update('gateOpenTime', e.target.value)}
                />
                <label>Gate Opening Time (Morning)</label>
             </div>
          </div>
          <p className="text-xs text-text-muted mt-5 leading-relaxed bg-bg-muted/50 border border-border/60 rounded-2xl px-4 py-3">
            These values are stored in Firestore (<span className="font-mono font-bold text-text-secondary">settings/general</span>) and describe the
            institution's policy for reference by staff. Enforcement of late returns and emergency overrides is done by wardens.
          </p>
        </div>

        {/* Automation Timers */}
        <div className="relative overflow-hidden rounded-[26px] bg-white/85 backdrop-blur-xl border border-border/80 shadow-[0_20px_50px_-30px_rgba(76,29,149,0.4)] p-5 sm:p-7">
          <div className="absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />
          <h2 className="font-extrabold font-sora text-text-primary tracking-tight pb-4 mb-2 border-b border-border/70 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-[0_8px_16px_-8px_rgba(245,158,11,0.8)]">
              <Timer size={15} />
            </span>
            Automation &amp; Timers
          </h2>

          <div className="divide-y divide-dashed divide-border/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
              <div>
                <p className="font-extrabold text-text-primary text-[13.5px]">Parent Approval Timeout</p>
                <p className="text-xs text-text-muted mt-0.5">Expected response window before wardens follow up with the parent.</p>
              </div>
              <div className="w-full sm:w-36 flex-shrink-0">
                <select
                  value={settings.parentApprovalTimeoutHours}
                  onChange={(e) => update('parentApprovalTimeoutHours', Number(e.target.value))}
                  className="w-full h-10 bg-bg-muted/60 border border-border/80 rounded-xl px-3 text-[13px] font-bold text-text-primary outline-none focus:border-brand-400 focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
                >
                  <option value={2}>2 Hours</option>
                  <option value={4}>4 Hours</option>
                  <option value={8}>8 Hours</option>
                  <option value={12}>12 Hours</option>
                  <option value={24}>24 Hours</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
              <div>
                <p className="font-extrabold text-text-primary text-[13.5px]">QR Code Validity Buffer</p>
                <p className="text-xs text-text-muted mt-0.5">Time allowed to exit after the 'Out Time' has passed.</p>
              </div>
              <div className="w-full sm:w-36 flex-shrink-0">
                <select
                  value={settings.qrBufferMinutes}
                  onChange={(e) => update('qrBufferMinutes', Number(e.target.value))}
                  className="w-full h-10 bg-bg-muted/60 border border-border/80 rounded-xl px-3 text-[13px] font-bold text-text-primary outline-none focus:border-brand-400 focus:shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition-all"
                >
                  <option value={15}>15 Mins</option>
                  <option value={30}>30 Mins</option>
                  <option value={60}>1 Hour</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
               <div>
                  <p className="font-extrabold text-text-primary text-[13.5px] flex items-center gap-2 flex-wrap">
                     Strict Mode (Late Returns)
                     {settings.strictMode && (
                       <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-600 px-2.5 py-0.5 rounded-full text-[9.5px] uppercase tracking-[0.08em] font-extrabold border border-rose-200/80">
                         <AlertTriangle size={10} /> Warning Active
                       </span>
                     )}
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">Flag students for review after N late returns in a month.</p>
               </div>
               <div className="flex items-center gap-3 flex-shrink-0">
                 <label className="relative inline-flex items-center cursor-pointer">
                   <input
                     type="checkbox"
                     className="sr-only peer"
                     checked={settings.strictMode}
                     onChange={(e) => update('strictMode', e.target.checked)}
                   />
                   <div className="w-12 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:shadow-sm after:rounded-full after:h-[22px] after:w-[22px] after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-indigo-500 peer-checked:to-fuchsia-500"></div>
                 </label>
                 <input
                   type="number"
                   min={1}
                   value={settings.lateReturnThreshold}
                   onChange={(e) => update('lateReturnThreshold', Number(e.target.value))}
                   disabled={!settings.strictMode}
                   aria-label="Late return threshold"
                   className="w-[68px] h-10 bg-bg-muted/60 border border-border/80 rounded-xl px-2 text-sm font-extrabold text-center text-text-primary outline-none focus:border-brand-400 disabled:opacity-40"
                 />
               </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={() => { setSettings({ ...DEFAULT_SETTINGS }); toast('Defaults restored — click Save Changes to apply.'); }}
            className="btn btn-ghost text-[13px] gap-2 text-text-secondary h-11"
          >
            <RotateCcw size={14} /> Reset to Defaults
          </button>
          <button type="submit" className="btn btn-primary h-11 px-6 text-sm" disabled={isSaving}>
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {isSaving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </form>
  );
};

export default AdminSettingsPage;
