'use client';
// Settings → Shipping → Ship Methods: the methods this store offers. Which ones each supplier can use is set on the supplier (Shipping tab).
import { useEffect, useState } from 'react';
import { Toast, useToast } from '@/shared/components/ui/Toast';

const field = 'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500';
const lbl = 'block text-xs font-medium text-gray-500 mb-1';
const EMPTY = { id: null, name: '', description: '', tracking_url: '' };

export default function ShipMethodsCard() {
  const { toast, showToast } = useToast();
  const [methods, setMethods] = useState(null);
  const [draft, setDraft] = useState(null); // the method being added / edited
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/settings/ship-methods').then((r) => r.json()).then((j) => setMethods(j.methods ?? [])).catch(() => setMethods([]));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch('/api/settings/ship-methods', { method: draft.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? 'Save failed');
      setMethods((list) => (draft.id ? list.map((m) => (m.id === j.method.id ? j.method : m)) : [...list, j.method]).sort((a, b) => a.name.localeCompare(b.name)));
      setDraft(null);
      showToast('Ship method saved.');
    } catch (err) { showToast(err.message, 'error'); } finally { setSaving(false); }
  }

  async function remove(m) {
    if (!window.confirm(`Remove "${m.name}"? It will be taken off every supplier that uses it. Past shipments are not changed.`)) return;
    try {
      const res = await fetch(`/api/settings/ship-methods?id=${m.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? 'Remove failed');
      setMethods((list) => list.filter((x) => x.id !== m.id));
      showToast('Ship method removed.');
    } catch (err) { showToast(err.message, 'error'); }
  }

  if (!methods) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <Toast message={toast.message} type={toast.type} />
      <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Ship Methods</h3>
          <p className="mt-0.5 text-xs text-gray-500">The ship methods available in Stock Buddy. Choose which ones each supplier can use on the supplier’s Shipping tab.</p>
        </div>
        {!draft && <button type="button" onClick={() => setDraft({ ...EMPTY })} className="shrink-0 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">Add Ship Method</button>}
      </div>

      {draft && (
        <div className="space-y-3 border-b border-gray-200 bg-gray-50 px-4 py-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className={lbl}>Name <span className="text-red-600">*</span></label><input className={field} maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. UPS Ground" /></div>
            <div><label className={lbl}>Description</label><input className={field} maxLength={200} value={draft.description ?? ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
            <div><label className={lbl}>Tracking URL</label><input className={field} value={draft.tracking_url ?? ''} onChange={(e) => setDraft({ ...draft, tracking_url: e.target.value })} placeholder="https://www.ups.com/track?tracknum={tracking_number}" /></div>
          </div>
          <p className="text-xs text-gray-500">In the Tracking URL, <code className="rounded bg-gray-100 px-1">{'{tracking_number}'}</code> is replaced with the shipment’s PRO/Tracking Number, so it can be opened as a link on the PO’s Shipments tab.</p>
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={saving} className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-md border border-gray-300 px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-100">Cancel</button>
          </div>
        </div>
      )}

      {methods.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-gray-500">No ship methods yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              <th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Description</th><th className="px-4 py-2 font-medium">Tracking URL</th><th className="w-32 px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {methods.map((m) => (
              <tr key={m.id} className="border-b border-gray-50 last:border-0">
                <td className="px-4 py-2 font-medium text-gray-800">{m.name}</td>
                <td className="px-4 py-2 text-gray-600">{m.description || '—'}</td>
                <td className="max-w-xs truncate px-4 py-2 text-gray-600" title={m.tracking_url ?? ''}>{m.tracking_url || '—'}</td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <button type="button" onClick={() => setDraft({ ...m })} className="text-xs text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={() => remove(m)} className="ml-3 text-xs text-gray-500 hover:text-red-600">Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
