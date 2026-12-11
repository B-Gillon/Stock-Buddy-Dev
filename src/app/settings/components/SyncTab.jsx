'use client';
// Settings -> Sync: how much Sync Everything pulls from Shopify.
// TEMPORARY HOME: this setting is meant to move to the platform admin area so clients cannot change it.
import { useState, useEffect } from 'react';

export default function SyncTab() {
  const [value, setValue]     = useState('');
  const [limits, setLimits]   = useState({ min: 100, max: 2048 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [note, setNote]       = useState(null); // { ok, text }

  useEffect(() => {
    fetch('/api/sync-settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.maxVariantsPerProduct != null) setValue(String(d.maxVariantsPerProduct));
        if (d.min && d.max) setLimits({ min: d.min, max: d.max });
      })
      .catch(() => setNote({ ok: false, text: 'Could not load the setting.' }))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true); setNote(null);
    try {
      const res = await fetch('/api/sync-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxVariantsPerProduct: Number(value) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Save failed.');
      setValue(String(d.maxVariantsPerProduct));
      setNote({ ok: true, text: 'Saved. It applies the next time Sync Everything runs.' });
    } catch (e) {
      setNote({ ok: false, text: e.message });
    } finally {
      setSaving(false);
      setTimeout(() => setNote(null), 6000);
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-gray-500">Loading…</p>;

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Sync</h2>
        <p className="mt-1 text-sm text-gray-500">Controls how much Sync Everything pulls in from Shopify.</p>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-800 mb-1">Max variants per product</h3>
        <p className="text-xs text-gray-500 mb-3">
          The most variants Stock Buddy loads for any one product. If a product has more variants than this, the extra
          variants are not loaded. Allowed range: {limits.min} to {limits.max} (Shopify's own limit is {limits.max}).
        </p>
        <div className="max-w-xs">
          <input
            type="number"
            min={limits.min}
            max={limits.max}
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition-colors"
          />
        </div>
      </div>

      {note && <p className={`text-sm ${note.ok ? 'text-gray-700' : 'text-red-600'}`}>{note.text}</p>}

      <div className="pt-6 border-t border-gray-100 flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={saving || value === ''}
          className="inline-flex items-center gap-2 px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
