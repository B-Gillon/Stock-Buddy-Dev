'use client';
// Settings -> Scheduler -> Sync: this store's sync controls (run a full sync now, scheduled full and incremental syncs,
// and whether the app syncs when it is opened). Saved per store.
import { useState, useEffect, useCallback } from 'react';
import ContextualSaveBar from '@/app/components/ContextualSaveBar';
import { useEmbedded } from '@/app/components/BrandingContext';

const btn = 'inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';
const sel = 'rounded border border-gray-300 bg-white px-2 py-1 text-sm';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
const minutesLabel = (m) => (m === 0 ? 'Off' : m < 60 ? `Every ${m} minutes` : m === 60 ? 'Every hour' : m % 60 === 0 ? `Every ${m / 60} hours` : `Every ${m} minutes`);
const gapLabel = (m) => (m === 0 ? 'Every time the app is opened' : `Only if the last sync was over ${m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : `${m / 60} hours`} ago`);
const when = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };

export default function SyncSettingsCard() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const embedded = useEmbedded();
  const [note, setNote] = useState(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/sync/settings');
    const d = await res.json().catch(() => null);
    if (res.ok && d) { setData(d); setForm((f) => f ?? d.settings); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data || !form) return <p className="text-sm text-gray-500">Loading…</p>;

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(data.settings);
  const tz = browserTz();
  const flash = (n) => { setNote(n); setTimeout(() => setNote(null), 7000); };

  async function save() {
    setSaving(true); setNote(null);
    try {
      // Times are kept in the time zone of the browser that saved them
      const res = await fetch('/api/sync/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, tz }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Save failed');
      setData(d); setForm(d.settings); flash({ ok: true, text: 'Saved.' });
    } catch (e) { flash({ ok: false, text: e.message }); }
    finally { setSaving(false); }
  }

  async function fullNow() {
    setRunning(true); setNote(null);
    try {
      const res = await fetch('/api/sync/all', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'full' }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.success === false) throw new Error(Array.isArray(d.errors) && d.errors.length ? d.errors.join('; ') : (d.error ?? 'The sync failed.'));
      flash(d.skipped ? { ok: false, text: 'A sync is already running.' } : { ok: true, text: 'Full sync complete.' });
    } catch (e) { flash({ ok: false, text: `Sync failed: ${e.message}` }); }
    finally { setRunning(false); await load(); }
  }

  const fullOn = form.full !== 'off';
  const incChoices = [0, 15, 30, 60, 120, 240, 360, 720, 1440];
  const gaps = [0, 5, 15, 30, 60, 120];

  return (
    <div className="rounded-lg border border-gray-200 p-4 space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">Sync with Shopify</h3>
        <p className="mt-0.5 text-xs text-gray-500">A regular sync brings in only what changed in Shopify since the last one. A full sync re-reads every product, variant and inventory level.</p>
        <p className="mt-1 text-xs text-gray-500">Last sync: {when(data.last_synced_at)} · Last full sync: {when(data.last_full_at)}</p>
      </div>

      {/* Full sync */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <h4 className="text-sm font-medium text-gray-800">Full sync</h4>
          <button type="button" className={btn} disabled={running} onClick={fullNow}>{running ? 'Running…' : 'Run full sync now'}</button>
        </div>
        {running && <p className="text-xs text-gray-500">A full sync can take several minutes for a large catalog. You can keep using the app.</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-700">
          <label className="flex items-center gap-2">Schedule
            <select className={sel} value={form.full} onChange={(e) => set({ full: e.target.value })}>
              <option value="off">Off</option><option value="nightly">Nightly</option><option value="weekly">Weekly</option>
            </select>
          </label>
          {form.full === 'weekly' && (
            <label className="flex items-center gap-2">on
              <select className={sel} value={form.full_day} onChange={(e) => set({ full_day: Number(e.target.value) })}>
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </label>
          )}
          {fullOn && (
            <label className="flex items-center gap-2">at
              <select className={sel} value={form.full_hour} onChange={(e) => set({ full_hour: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span className="text-xs text-gray-500">({tz})</span>
            </label>
          )}
        </div>
        <p className="text-xs text-gray-500">{fullOn ? `Next scheduled full sync: ${when(data.next_full_at)}` : 'No scheduled full sync.'}</p>
      </div>

      {/* Incremental */}
      <div className="space-y-2 border-t border-gray-100 pt-4">
        <h4 className="text-sm font-medium text-gray-800">Regular syncs (changes only)</h4>
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-700">Scheduled
          <select className={sel} value={form.incremental_minutes} onChange={(e) => set({ incremental_minutes: Number(e.target.value) })}>
            {incChoices.map((m) => <option key={m} value={m}>{minutesLabel(m)}</option>)}
          </select>
        </label>
        <p className="text-xs text-gray-500">{form.incremental_minutes > 0 ? `Next scheduled sync: about ${when(data.next_incremental_at)}` : 'No scheduled regular syncs.'}</p>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600" checked={form.auto_on_open} onChange={(e) => set({ auto_on_open: e.target.checked })} />
          Sync when the app is opened
        </label>
        {form.auto_on_open && (
          <label className="flex flex-wrap items-center gap-2 pl-6 text-sm text-gray-700">When
            <select className={sel} value={form.open_gap_minutes} onChange={(e) => set({ open_gap_minutes: Number(e.target.value) })}>
              {gaps.map((m) => <option key={m} value={m}>{gapLabel(m)}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
        {note && <span className={`text-sm ${note.ok ? 'text-green-600' : 'text-red-600'}`}>{note.text}</span>}
        {!embedded && <button type="button" onClick={save} disabled={!dirty || saving} className="inline-flex items-center px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save Changes'}</button>}
      </div>
      <ContextualSaveBar id="sync-save-bar" open={dirty} saving={saving} onSave={save} onDiscard={() => setForm(data.settings)} />
    </div>
  );
}
