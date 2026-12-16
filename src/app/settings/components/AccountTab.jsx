'use client';
// Settings -> Account: the store's name, its logos for emails and the page header, and the colors of the page header.
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import LogoDropzone from './LogoDropzone';
import ContextualSaveBar from '@/app/components/ContextualSaveBar';
import { useEmbedded } from '@/app/components/BrandingContext';

const card = 'rounded-lg border border-gray-200 bg-white p-5 space-y-4';
const field = 'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500';
const lbl = 'block text-sm font-medium text-gray-700 mb-1';
const btn = 'inline-flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed';

function LogoUpload({ kind, title, help, has, fallbackText, onSaved }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const loadCurrent = useCallback(async () => {
    if (!has) { setPreview(null); return; }
    const r = await fetch(`/api/settings/logo?kind=${kind}`);
    if (r.ok) setPreview(URL.createObjectURL(await r.blob()));
  }, [kind, has]);
  useEffect(() => { loadCurrent(); }, [loadCurrent]);

  function choose(f) { setFile(f); setMsg(null); setPreview(URL.createObjectURL(f)); }

  async function upload() {
    setBusy(true); setMsg(null);
    try {
      const form = new FormData(); form.append('logo', file);
      const res = await fetch(`/api/settings/logo?kind=${kind}`, { method: 'POST', body: form });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Upload failed');
      setFile(null); setMsg({ ok: true, text: 'Logo saved.' }); onSaved?.();
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  }

  async function remove() {
    setMsg(null);
    if (file) { setFile(null); await loadCurrent(); return; }   // just discard the chosen file
    setBusy(true);
    try {
      const res = await fetch(`/api/settings/logo?kind=${kind}`, { method: 'DELETE' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Remove failed');
      setPreview(null); setMsg({ ok: true, text: `Logo removed. ${fallbackText}.` }); onSaved?.();
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  }

  // Both logo cards use the same fixed layout, so boxes, text lines and buttons line up whatever the text or image is.
  return (
    <div className="flex flex-col">
      <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
      <div className="mt-2 mb-3 text-xs text-gray-500 md:min-h-[4rem]">{help}</div>
      <LogoDropzone height={180} preview={preview} onFile={choose} onRemove={(file || has) ? remove : undefined} />
      <p className="mt-2 text-center text-xs text-gray-400">PNG or JPG · Max 2 MB</p>
      <p className={`mt-1 min-h-[2rem] text-center text-xs ${msg ? (msg.ok ? 'text-green-600' : 'text-red-600') : 'text-gray-400'}`}>
        {msg ? msg.text : (!preview ? fallbackText : '')}
      </p>
      <button type="button" className={`${btn} w-full justify-center`} disabled={!file || busy} onClick={upload}>{busy ? 'Working…' : 'Upload Logo'}</button>
    </div>
  );
}

export default function AccountTab() {
  const router = useRouter();
  const embedded = useEmbedded();
  const [data, setData] = useState(null);
  const [name, setName] = useState('');
  const [colors, setColors] = useState({ accent: '', header_text: '', header_bg: '' });
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const [errs, setErrs] = useState({});   // field errors, shown only after Save is tried

  const load = useCallback(async () => {
    const res = await fetch('/api/account');
    const d = await res.json().catch(() => null);
    if (res.ok && d) { setData(d); setName(d.store_name); setColors(d.colors); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return <p className="py-10 text-center text-sm text-gray-500">Loading…</p>;

  const dirty = name !== data.store_name || Object.keys(colors).some((k) => (colors[k] ?? '').trim() !== (data.colors[k] ?? ''));

  function discard() { setName(data.store_name); setColors(data.colors); setNote(null); setErrs({}); }

  async function save() {
    const e = {};
    if (!name.trim()) e.name = 'Enter a store name.';
    for (const [k, v] of Object.entries(colors)) {
      const t = (v ?? '').trim();
      if (t && !/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) e[k] = 'Enter a hex color such as #155dfc, or leave it empty for the standard color.';
    }
    setErrs(e);
    if (Object.keys(e).length) return;
    setSaving(true); setNote(null);
    try {
      const res = await fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ store_name: name, colors }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Save failed');
      setData(d); setName(d.store_name); setColors(d.colors);
      setNote({ ok: true, text: 'Saved.' });
      router.refresh();   // re-draws the page with the new colors
    } catch (e) { setNote({ ok: false, text: e.message }); }
    finally { setSaving(false); setTimeout(() => setNote(null), 6000); }
  }

  const colorRows = [
    { key: 'accent', label: 'Static text and button color', help: 'The “Stock Buddy” name in the header, and every blue button, link and highlight.' },
    { key: 'header_text', label: 'Header link color', help: 'The links in the header (Products, Inventory, and so on).' },
    { key: 'header_bg', label: 'Header color', help: 'The background of the header.' },
  ];

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Account</h2>
        <p className="mt-1 text-sm text-gray-500">Your store&apos;s name, logos and header colors.</p>
      </div>

      <div className={card}>
        <h3 className="text-sm font-semibold text-gray-800">Store</h3>
        <div>
          <label className={lbl}>Store Name</label>
          <input className={`${field} max-w-sm ${errs.name ? 'border-red-500!' : ''}`} value={name} maxLength={100} onChange={(e) => { setName(e.target.value); setErrs((x) => ({ ...x, name: null })); }} />
          {errs.name && <p className="mt-1 text-xs text-red-600">{errs.name}</p>}
          <p className="mt-1 text-xs text-gray-500">Used in the emails Stock Buddy sends your users. It starts as your Shopify store&apos;s name.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={lbl}>Shopify Store Address</label>
            <p className="text-sm text-gray-800">{data.shop_domain || '—'}</p>
          </div>
          <div>
            <label className={lbl}>Installed</label>
            <p className="text-sm text-gray-800">{data.installed_at ? new Date(data.installed_at).toLocaleDateString() : '—'}</p>
          </div>
        </div>
      </div>

      <div className={card}>
        <h3 className="text-sm font-semibold text-gray-800">Logos</h3>
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <LogoUpload kind="email" title="Logo for emails" has={data.has_email_logo} fallbackText="The PDF logo is used, if there is one" onSaved={load}
            help="Shown at the top of the emails Stock Buddy sends your users. If you leave it empty, the logo from Settings → PDF is used." />
          <LogoUpload kind="header" title="Logo for header" has={data.has_header_logo} fallbackText="The Stock Buddy logo is used" onSaved={() => { load(); router.refresh(); }}
            help="Replaces the SB logo at the top left of every page. Use a roughly square or horizontal logo, no wider than 3 times its height (for example 300 × 100 px)." />
        </div>
      </div>

      <div className={card}>
        <h3 className="text-sm font-semibold text-gray-800">Header colors</h3>
        <p className="text-xs text-gray-500">Enter a hex color such as #155dfc. Leave a box empty to keep the standard color.</p>
        <div className="space-y-4">
          {colorRows.map((r) => (
            <div key={r.key}>
              <label className={lbl}>{r.label}</label>
              <input className={`${field} max-w-[11rem] font-mono ${errs[r.key] ? 'border-red-500!' : ''}`} value={colors[r.key] ?? ''} maxLength={7} placeholder={data.defaults[r.key]}
                onChange={(e) => { setColors((c) => ({ ...c, [r.key]: e.target.value })); setErrs((x) => ({ ...x, [r.key]: null })); }} />
              {errs[r.key] && <p className="mt-1 text-xs text-red-600">{errs[r.key]}</p>}
              <p className="mt-1 text-xs text-gray-500">{r.help}</p>
            </div>
          ))}
        </div>
      </div>

      <ContextualSaveBar id="account-save-bar" open={dirty} saving={saving} onSave={save} onDiscard={discard} />
      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
        {note && <span className={`text-sm ${note.ok ? 'text-green-600' : 'text-red-600'}`}>{note.text}</span>}
        {!embedded && <button type="button" className={btn} onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save Changes'}</button>}
      </div>
    </div>
  );
}
