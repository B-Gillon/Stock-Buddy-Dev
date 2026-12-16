'use client';

import { useState, useEffect } from 'react';
import LogoDropzone from './LogoDropzone';
import ContextualSaveBar from '@/app/components/ContextualSaveBar';
import useSavedBaseline from '@/app/components/useSavedBaseline';
import { useEmbedded } from '@/app/components/BrandingContext';

function Label({ children }) {
  return (
    <label className="block text-xs font-medium text-gray-600 mb-1">{children}</label>
  );
}

function Input({ className = '', ...props }) {
  return (
    <input
      className={`w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition-colors ${className}`}
      {...props}
    />
  );
}

function SaveButton({ onClick, saving }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      className="w-full mt-4 inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
    >
      {saving ? 'Saving…' : 'Save Changes'}
    </button>
  );
}

// ── PDF Tab ───────────────────────────────────────────────────────────────────
export default function PDFTab() {
  const [logoFile,       setLogoFile]       = useState(null);
  const [hasOwnLogo,     setHasOwnLogo]     = useState(false);
  const [logoPreview,    setLogoPreview]    = useState(null);
  const [contactName,    setContactName]    = useState('');
  const [contactEmail,   setContactEmail]   = useState('');
  const [contactPhone,   setContactPhone]   = useState('');
  const [savingLogo,     setSavingLogo]     = useState(false);
  const [savingContact,  setSavingContact]  = useState(false);
  const [logoStatus,     setLogoStatus]     = useState(null);
  const [logoError,      setLogoError]      = useState('');
  const [contactStatus,  setContactStatus]  = useState(null);
  const [previewKey,     setPreviewKey]     = useState(0);
  const embedded = useEmbedded();
  const [emailError, setEmailError] = useState('');
  const [contactError, setContactError] = useState('');
  const sb = useSavedBaseline({ contactName, contactEmail, contactPhone });
  const [previewLoading, setPreviewLoading] = useState(true);

  // Set initial preview key on client only (avoids hydration mismatch with Date.now())
  useEffect(() => { setPreviewKey(Date.now()); }, []);

  // Load existing settings and check for logo on mount
  useEffect(() => {
    async function load() {
      const res  = await fetch('/api/settings?keys=pdf.contact_name,pdf.contact_email,pdf.contact_phone');
      const data = await res.json();
      setContactName(data['pdf.contact_name']  || '');
      setContactEmail(data['pdf.contact_email'] || '');
      setContactPhone(data['pdf.contact_phone'] || '');
      sb.markClean({ contactName: data['pdf.contact_name'] || '', contactEmail: data['pdf.contact_email'] || '', contactPhone: data['pdf.contact_phone'] || '' });
    }
    load();

    // Check if a logo already exists on the server
    loadServerLogo();
  }, []);

  // Shows the store's saved logo (or the Stock Buddy default when it has none)
  async function loadServerLogo() {
    try {
      const r = await fetch('/api/settings/logo');
      if (!r.ok) { setLogoPreview(null); setHasOwnLogo(false); return; }
      setHasOwnLogo(r.headers.get('X-Logo-Own') === '1');
      setLogoPreview(URL.createObjectURL(await r.blob()));
    } catch { /* leave as is */ }
  }

  function handleLogoFile(file) {
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoStatus(null);
  }

  async function handleLogoRemove() {
    setLogoStatus(null);
    if (logoFile) { setLogoFile(null); await loadServerLogo(); return; }   // just discard the chosen file
    try {
      const res = await fetch('/api/settings/logo', { method: 'DELETE' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Remove failed'); }
      setPreviewKey(Date.now());
      await loadServerLogo();   // back to the Stock Buddy logo
      setLogoStatus('removed');
    } catch (err) {
      setLogoError(err.message || 'Remove failed.');
      setLogoStatus('error');
    }
  }

  async function handleSaveLogo() {
    if (!logoFile) return;
    setSavingLogo(true);
    setLogoStatus(null);
    try {
      const form = new FormData();
      form.append('logo', logoFile);
      const res = await fetch('/api/settings/logo', { method: 'POST', body: form });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Upload failed'); }
      setLogoStatus('saved');
      setLogoFile(null);
      setHasOwnLogo(true);
      setPreviewKey(Date.now());
    } catch (err) {
      setLogoError(err.message || 'Upload failed.');
      setLogoStatus('error');
    } finally {
      setSavingLogo(false);
    }
  }

  function discardContact() {
    if (!sb.baseline) return;
    setContactName(sb.baseline.contactName); setContactEmail(sb.baseline.contactEmail); setContactPhone(sb.baseline.contactPhone);
    setContactStatus(null); setEmailError(''); setContactError('');
  }

  async function handleSaveContact() {
    if (contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setEmailError('Enter a valid email address, such as orders@company.com.');
      return;
    }
    setEmailError(''); setContactError('');
    setSavingContact(true);
    setContactStatus(null);
    try {
      const res = await fetch('/api/settings', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          'pdf.contact_name':  contactName,
          'pdf.contact_email': contactEmail,
          'pdf.contact_phone': contactPhone,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The contact info could not be saved.');
      sb.markClean({ contactName, contactEmail, contactPhone });
      setContactStatus('saved');
      setPreviewKey(Date.now());
    } catch (err) {
      setContactError(err.message || 'The contact info could not be saved.');
      setContactStatus('error');
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <div className="flex gap-4 items-stretch" style={{ minHeight: '600px' }}>

      {/* ── Left column ── */}
      <div className="flex flex-col gap-4" style={{ width: '25%', minWidth: '200px' }}>

        {/* Logo card */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex flex-col">
          <h3 className="text-sm font-semibold text-gray-800 mb-3">Logo</h3>
          <LogoDropzone preview={logoPreview} onFile={handleLogoFile} onRemove={(logoFile || hasOwnLogo) ? handleLogoRemove : undefined} />

          {/* Format guidance — always visible regardless of upload state */}
          <p className="text-xs text-gray-400 mt-2 text-center leading-snug">
            PNG or JPG · Max 2 MB<br />Recommended: 300 × 100 px (horizontal)
          </p>

          {logoStatus === 'removed' && <p className="text-xs text-green-600 mt-2 text-center">Logo removed. The Stock Buddy logo is used.</p>}
          {logoStatus === 'saved' && <p className="text-xs text-green-600 mt-2 text-center">Logo saved.</p>}
          {logoStatus === 'error' && <p className="text-xs text-red-600 mt-2 text-center">{logoError || 'Upload failed.'}</p>}
          <button
            type="button"
            onClick={handleSaveLogo}
            disabled={!logoFile || savingLogo}
            className="w-full mt-3 inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {savingLogo ? 'Uploading…' : 'Upload Logo'}
          </button>
        </div>

        {/* Contact Info card */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex flex-col flex-1">
          <h3 className="text-sm font-semibold text-gray-800 mb-1">Contact Info</h3>
          <p className="text-xs text-gray-500 mb-3">Appears in the Contact Info section of generated PDFs.</p>
          <div className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Purchasing Dept." />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={contactEmail} onChange={(e) => { setContactEmail(e.target.value); setEmailError(''); }} placeholder="orders@company.com" aria-invalid={!!emailError} className={emailError ? 'border-red-500!' : ''} />
              {emailError && <p className="text-xs text-red-600 mt-1">{emailError}</p>}
            </div>
            <div>
              <Label>Phone</Label>
              <Input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="(555) 123-4567" />
            </div>
          </div>
          {contactStatus === 'saved' && <p className="text-xs text-green-600 mt-2">Saved.</p>}
          {contactStatus === 'error' && <p className="text-xs text-red-600 mt-2">{contactError || 'The contact info could not be saved.'}</p>}
          <ContextualSaveBar id="pdf-save-bar" open={sb.dirty} saving={savingContact} onSave={handleSaveContact} onDiscard={discardContact} />
          {!embedded && <SaveButton onClick={handleSaveContact} saving={savingContact} />}
        </div>

      </div>

      {/* ── Right card: Preview ── */}
      <div className="flex-1 bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-800">PDF Preview</h3>
          <button
            type="button"
            onClick={() => { setPreviewLoading(true); setPreviewKey(Date.now()); }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-xs font-medium text-gray-600 rounded-md hover:bg-gray-50 transition-colors"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh Preview
          </button>
        </div>

        <div className="flex-1 relative rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
          {previewLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-10">
              <div className="flex flex-col items-center gap-2">
                <svg className="animate-spin h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <p className="text-xs text-gray-500">Generating preview…</p>
              </div>
            </div>
          )}
          <iframe
            key={previewKey}
            src={`/api/settings/pdf-preview?t=${previewKey}`}
            className="w-full h-full"
            style={{ minHeight: '520px' }}
            onLoad={() => setPreviewLoading(false)}
            title="PDF Preview"
          />
        </div>
      </div>

    </div>
  );
}
