import React, { useEffect, useState } from 'react';
import { Save, AlertTriangle, ShieldCheck, Loader2, RotateCcw } from 'lucide-react';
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
      <div className="max-w-4xl mx-auto page-enter flex items-center justify-center py-24 text-text-muted gap-2">
        <Loader2 className="animate-spin" size={22} /> Loading configuration…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl mx-auto page-enter">
      <div className="mb-6 flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold font-sora text-text-primary">System Configuration</h1>
          <p className="text-text-muted mt-1 text-sm">Set global rules and automation logic for the gate pass system.</p>
        </div>
        <button type="submit" className="btn btn-primary" disabled={isSaving}>
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {isSaving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      <div className="space-y-6">

        {/* Pass Rules */}
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6">
          <h2 className="font-bold font-sora text-text-primary border-b border-border pb-3 mb-6 flex items-center gap-2">
            <ShieldCheck size={18} className="text-accent-primary" /> Core Pass Rules
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
          <p className="text-xs text-text-muted mt-4">
            These values are stored in Firestore (<span className="font-mono">settings/general</span>) and describe the
            institution's policy for reference by staff. Enforcement of late returns and emergency overrides is done by wardens.
          </p>
        </div>

        {/* Automation Timers */}
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6">
          <h2 className="font-bold font-sora text-text-primary border-b border-border pb-3 mb-6 flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-500" /> Automation &amp; Timers
          </h2>

          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-text-primary text-sm">Parent Approval Timeout</p>
                <p className="text-xs text-text-muted mt-0.5">Expected response window before wardens follow up with the parent.</p>
              </div>
              <div className="w-32">
                <select
                  value={settings.parentApprovalTimeoutHours}
                  onChange={(e) => update('parentApprovalTimeoutHours', Number(e.target.value))}
                  className="w-full bg-bg-muted border border-border rounded-input px-3 py-2 text-sm outline-none"
                >
                  <option value={2}>2 Hours</option>
                  <option value={4}>4 Hours</option>
                  <option value={8}>8 Hours</option>
                  <option value={12}>12 Hours</option>
                  <option value={24}>24 Hours</option>
                </select>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4 pt-4 border-t border-border border-dashed">
              <div>
                <p className="font-semibold text-text-primary text-sm">QR Code Validity Buffer</p>
                <p className="text-xs text-text-muted mt-0.5">Time allowed to exit after the 'Out Time' has passed.</p>
              </div>
              <div className="w-32">
                <select
                  value={settings.qrBufferMinutes}
                  onChange={(e) => update('qrBufferMinutes', Number(e.target.value))}
                  className="w-full bg-bg-muted border border-border rounded-input px-3 py-2 text-sm outline-none"
                >
                  <option value={15}>15 Mins</option>
                  <option value={30}>30 Mins</option>
                  <option value={60}>1 Hour</option>
                </select>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4 pt-4 border-t border-border border-dashed">
               <div>
                  <p className="font-semibold text-text-primary text-sm flex items-center gap-2">
                     Strict Mode (Late Returns)
                     {settings.strictMode && (
                       <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded text-[10px] uppercase font-bold border border-red-200">Warning Active</span>
                     )}
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">Flag students for review after N late returns in a month.</p>
               </div>
               <div className="flex items-center gap-3">
                 <label className="relative inline-flex items-center cursor-pointer">
                   <input
                     type="checkbox"
                     className="sr-only peer"
                     checked={settings.strictMode}
                     onChange={(e) => update('strictMode', e.target.checked)}
                   />
                   <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-primary"></div>
                 </label>
                 <input
                   type="number"
                   min={1}
                   value={settings.lateReturnThreshold}
                   onChange={(e) => update('lateReturnThreshold', Number(e.target.value))}
                   disabled={!settings.strictMode}
                   className="w-16 bg-bg-muted border border-border rounded-input px-2 py-1 text-sm text-center outline-none disabled:opacity-50"
                 />
               </div>
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() => { setSettings({ ...DEFAULT_SETTINGS }); toast('Defaults restored — click Save Changes to apply.'); }}
            className="btn btn-ghost text-sm gap-2 text-text-muted"
          >
            <RotateCcw size={14} /> Reset to Defaults
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSaving}>
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {isSaving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </form>
  );
};

export default AdminSettingsPage;
