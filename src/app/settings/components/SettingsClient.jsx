'use client';

import { useState, useEffect, useRef } from 'react';
import AppLayout from '@/shared/components/layout/AppLayout';
import PDFTab from './PDFTab';
import CSVTab from './CSVTab';
import UsersTab from './UsersTab';
import ShipmentSettingsTab from './ShipmentSettingsTab';
import EmailAlertsTab from './EmailAlertsTab';
import SchedulerTab from './SchedulerTab';
import AccountTab from './AccountTab';
import ContextualSaveBar from '@/app/components/ContextualSaveBar';
import useSavedBaseline from '@/app/components/useSavedBaseline';
import { useEmbedded } from '@/app/components/BrandingContext';

// ── Shared UI helpers ──────────────────────────────────────────────────────────

function Label({ children, required }) {
  return (
    <label className="block text-sm font-medium text-gray-700 mb-1.5">
      {children}
      {required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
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

function Textarea({ className = '', ...props }) {
  return (
    <textarea
      className={`w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition-colors resize-none ${className}`}
      {...props}
    />
  );
}

function Select({ children, className = '', ...props }) {
  return (
    <select
      className={`w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition-colors ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

function SaveButton({ onClick, saving }) {
  const embedded = useEmbedded();
  if (embedded) return null;   // inside the Shopify admin, Shopify's save bar is used instead
  return (
    <div className="pt-6 border-t border-gray-100 flex justify-end">
      <button
        type="button"
        onClick={onClick}
        disabled={saving}
        className="inline-flex items-center gap-2 px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {saving ? 'Saving…' : 'Save Changes'}
      </button>
    </div>
  );
}

// ── Default email content ──────────────────────────────────────────────────────

const DEFAULT_EMAIL_SUBJECT = 'Purchase Order {{po_number}}';
const DEFAULT_EMAIL_BODY = `Dear {{supplier_name}},

Please find attached Purchase Order {{po_number}}.

PO Date: {{po_date}}
Expected Date: {{expected_date}}

Please confirm receipt of this order.

Thank you,
Stock Buddy`;

// ── Tab: Email ─────────────────────────────────────────────────────────────────

const PO_EMAIL_TAGS = [
  { tag: 'po_number',     text: 'The purchase order number.' },
  { tag: 'supplier_name', text: "The supplier's name." },
  { tag: 'po_date',       text: 'The date the purchase order was created.' },
  { tag: 'expected_date', text: 'The requested ship date.' },
];

function EmailTab() {
  const subjectRef = useRef(null);
  const bodyRef    = useRef(null);
  const lastField  = useRef('body');
  const [saving,      setSaving]      = useState(false);
  const [loading,     setLoading]     = useState(true);
  const [saveStatus,  setSaveStatus]  = useState(null); // 'saved' | 'error'
  const [subject,     setSubject]     = useState(DEFAULT_EMAIL_SUBJECT);
  const [body,        setBody]        = useState(DEFAULT_EMAIL_BODY);
  const [replyTo,     setReplyTo]     = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const sb = useSavedBaseline({ subject, body, replyTo });

  useEffect(() => {
    async function load() {
      let s = DEFAULT_EMAIL_SUBJECT, b = DEFAULT_EMAIL_BODY, r = '';
      try {
        const res  = await fetch('/api/settings?keys=email.subject,email.body,email.reply_to');
        const data = await res.json();
        if (data['email.subject'])  { setSubject(data['email.subject']); s = data['email.subject']; }
        if (data['email.body'])     { setBody(data['email.body']); b = data['email.body']; }
        if (data['email.reply_to']) { setReplyTo(data['email.reply_to']); r = data['email.reply_to']; }
      } catch (e) {
        console.error('Failed to load email settings:', e);
      } finally {
        sb.markClean({ subject: s, body: b, replyTo: r });
        setLoading(false);
      }
    }
    load();
  }, []);

  // Puts the tag where the cursor was in the subject or body
  function insertTag(tag) {
    const isSubject = lastField.current === 'subject';
    const el   = isSubject ? subjectRef.current : bodyRef.current;
    const cur  = isSubject ? subject : body;
    const text = `{{${tag}}}`;
    const start = el?.selectionStart ?? cur.length, end = el?.selectionEnd ?? cur.length;
    const next = cur.slice(0, start) + text + cur.slice(end);
    (isSubject ? setSubject : setBody)(next);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(start + text.length, start + text.length); } });
  }

  function handleReset() {
    setSubject(DEFAULT_EMAIL_SUBJECT);
    setBody(DEFAULT_EMAIL_BODY);
  }

  async function handleSave() {
    setSaving(true);
    setSaveStatus(null);
    try {
      const res = await fetch('/api/settings', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          'email.subject':  subject,
          'email.body':     body,
          'email.reply_to': replyTo,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      sb.markClean({ subject, body, replyTo });
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveStatus(null), 3000);
    }
  }

  const renderedSubject = subject
    .replace('{{po_number}}', 'PO-20260402-5181')
    .replace('{{supplier_name}}', 'Brandon Supplier');

  const renderedBody = body
    .replace(/{{po_number}}/g, 'PO-20260402-5181')
    .replace(/{{supplier_name}}/g, 'Brandon Supplier')
    .replace(/{{po_date}}/g, '4/2/2026')
    .replace(/{{expected_date}}/g, '4/15/2026');

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <svg className="animate-spin h-5 w-5 text-blue-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
        <span className="ml-2 text-sm text-gray-500">Loading settings…</span>
      </div>
    );
  }

  return (
    <div className="flex gap-5">
    <div className="min-w-0 flex-1 space-y-6">

      <div>
        <Label>Email Subject Template</Label>
        <Input ref={subjectRef} type="text" value={subject} onFocus={() => { lastField.current = 'subject'; }} onChange={(e) => setSubject(e.target.value)} />
      </div>

      <div>
        <Label>Email Body Template</Label>
        <Textarea ref={bodyRef} value={body} onFocus={() => { lastField.current = 'body'; }} onChange={(e) => setBody(e.target.value)} rows={10} />
      </div>

      <div>
        <Label>Reply-To Email Address</Label>
        <Input
          type="email"
          value={replyTo}
          onChange={(e) => setReplyTo(e.target.value)}
          placeholder="e.g. purchasing@company.com"
          className="max-w-sm"
        />
        <p className="text-xs text-gray-500 mt-1">
          If set, supplier replies will go to this address instead of the sender.
        </p>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button type="button" onClick={handleReset}
          className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 rounded-md hover:bg-gray-50 transition-colors">
          Reset to Default
        </button>
        <button type="button" onClick={() => setPreviewOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 rounded-md hover:bg-gray-50 transition-colors">
          Preview Email
        </button>
        {saveStatus === 'saved' && (
          <span className="text-xs text-green-600 font-medium">Saved</span>
        )}
        {saveStatus === 'error' && (
          <span className="text-xs text-red-600 font-medium">The email settings could not be saved. Try again.</span>
        )}
      </div>

      <ContextualSaveBar id="email-save-bar" open={sb.dirty} saving={saving} onSave={handleSave} onDiscard={() => { if (sb.baseline) { setSubject(sb.baseline.subject); setBody(sb.baseline.body); setReplyTo(sb.baseline.replyTo); } }} />
      <SaveButton onClick={handleSave} saving={saving} />
    </div>

    <aside className="w-64 shrink-0 self-start rounded-lg border border-gray-200 bg-gray-50 p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Tags</h3>
      <p className="mt-1 text-xs text-gray-500">Click a tag to put it in the subject or message. Each one is replaced with the real value when the email is sent.</p>
      <ul className="mt-2 space-y-2">
        {PO_EMAIL_TAGS.map((t) => (
          <li key={t.tag}>
            <button type="button" onClick={() => insertTag(t.tag)} className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-blue-700 ring-1 ring-gray-200 hover:bg-blue-50">{`{{${t.tag}}}`}</button>
            <p className="mt-0.5 text-xs text-gray-500">{t.text}</p>
          </li>
        ))}
      </ul>
    </aside>

      {/* ── Email Preview Modal ─────────────────────────────────────────────
          Uses max-h-[90vh] + overflow-y-auto so it never clips off screen.
          The Close button is sticky at the bottom so it's always reachable. */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setPreviewOpen(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-auto flex flex-col"
               style={{ maxHeight: '90vh' }}>

            {/* Header — always visible */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
              <h3 className="text-base font-semibold text-gray-900">Email Preview</h3>
              <button type="button" onClick={() => setPreviewOpen(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Scrollable content */}
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
              <div className="bg-gray-50 rounded-md px-4 py-3 border border-gray-200">
                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mb-1">Subject</p>
                <p className="text-sm text-gray-900 font-medium">{renderedSubject}</p>
              </div>
              <div className="bg-gray-50 rounded-md px-4 py-3 border border-gray-200">
                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mb-2">Body</p>
                <pre className="text-sm text-gray-800 whitespace-pre-wrap font-sans">{renderedBody}</pre>
              </div>
              {replyTo && (
                <p className="text-xs text-gray-500">Reply-To: <span className="text-gray-700">{replyTo}</span></p>
              )}
            </div>

            {/* Footer — sticky at bottom, always visible */}
            <div className="flex-shrink-0 px-6 py-4 border-t border-gray-100 flex justify-end bg-white rounded-b-xl">
              <button type="button" onClick={() => setPreviewOpen(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200 transition-colors">
                Close
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

// ── Tab: Purchase Orders ───────────────────────────────────────────────────────

function PurchaseOrdersTab({ poNextNumber: initialPoNextNumber, poNumberLocked }) {
  const [saving, setSaving]             = useState(false);
  const [saveError, setSaveError]       = useState(null);
  const [poFormat, setPoFormat]         = useState('PO-{DATE}-{NUM}');
  const [nextPoNumber, setNextPoNumber] = useState(initialPoNextNumber || '00001');
  const sb = useSavedBaseline({ poFormat, nextPoNumber });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { sb.markClean({ poFormat, nextPoNumber }); }, []);

  async function handleSave() {
    if (!poNumberLocked && (!/^\d+$/.test(nextPoNumber) || parseInt(nextPoNumber, 10) < 1)) {
      setSaveError('Enter a starting PO number using digits only, such as 00001.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const payload = { po_format: poFormat };
      if (!poNumberLocked) payload.po_next_number = nextPoNumber;
      const res = await fetch('/api/settings', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to save settings.');
      sb.markClean({ poFormat, nextPoNumber });
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const displayNextNumber = poNumberLocked ? (initialPoNextNumber || '00001') : (nextPoNumber || '00001');
  const numWidth = Math.max(4, String(displayNextNumber).length);

  return (
    <div className="space-y-4">
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm px-8 py-7 space-y-8">

      <div className="flex flex-wrap items-start gap-x-10 gap-y-6">
        <div className="w-72">
          <h3 className="text-sm font-semibold text-gray-800 mb-1">PO Number Format</h3>
          <p className="text-xs text-gray-500 mb-3">
            Use <code className="bg-gray-100 px-1 rounded text-xs">{'{DATE}'}</code> for the current date (MMDDYY) and{' '}
            <code className="bg-gray-100 px-1 rounded text-xs">{'{NUM}'}</code> for the sequence number.
          </p>
          <Input type="text" value={poFormat} onChange={(e) => setPoFormat(e.target.value)} placeholder="e.g. PO-{DATE}-{NUM}" />
          {poFormat && (
            <p className="text-xs text-gray-500 mt-2">
              Example: <span className="font-mono text-gray-700">
                {poFormat
                  .replace('{DATE}', (() => { const [y, m, d] = new Date().toISOString().slice(0, 10).split('-'); return `${m}${d}${y.slice(2)}`; })())
                  .replace('{NUM}', String(displayNextNumber).padStart(numWidth, '0'))
                }
              </span>
            </p>
          )}
        </div>

        <div className="w-44">
          <h3 className="text-sm font-semibold text-gray-800 mb-1">Next PO Number</h3>
          <p className="text-xs text-gray-500 mb-3">
            Starting sequence number. Can be changed until the first PO is created. If left as is, 00001 is used.
          </p>
          {poNumberLocked ? (
            <div className="flex items-center gap-2">
              <p className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-md text-sm text-gray-500 w-full">
                {String(initialPoNextNumber || '00001').padStart(numWidth, '0')}
              </p>
              <span className="text-xs text-gray-400 whitespace-nowrap">Locked</span>
            </div>
          ) : (
            <Input type="text" inputMode="numeric" value={nextPoNumber} onChange={(e) => { setNextPoNumber(e.target.value.replace(/\D/g, '')); setSaveError(null); }} placeholder="00001" aria-invalid={!!saveError} className={saveError ? 'border-red-500!' : ''} />
          )}
          {saveError && <p className="text-xs text-red-600 mt-2">{saveError}</p>}
          {!poNumberLocked && (
            <p className="text-xs text-amber-600 mt-2">⚠ Cannot be changed after the first PO is created.</p>
          )}
        </div>
      </div>

      <ContextualSaveBar id="po-save-bar" open={sb.dirty} saving={saving} onSave={handleSave} onDiscard={() => { if (sb.baseline) { setPoFormat(sb.baseline.poFormat); setNextPoNumber(sb.baseline.nextPoNumber); setSaveError(null); } }} />
      <SaveButton onClick={handleSave} saving={saving} />

    </div>

    <div className="bg-white rounded-lg border border-gray-200 shadow-sm px-8 py-7">
      <CSVTab />
    </div>
    </div>
  );
}

// ── Main Settings component ────────────────────────────────────────────────────

const TABS = ['Account', 'PDF', 'Purchase Orders', 'Shipping', 'Emails', 'Scheduler', 'Users'];

export default function SettingsClient({ suppliers, locations, poNextNumber, poNumberLocked, showScheduler = false }) {
  const [activeTab, setActiveTab] = useState('Account');
  const tabs = TABS;

  return (
    <AppLayout title="Settings" showActionBar={false} bareLayout={true}>
      <div className="space-y-4">

        {/* Tab bar */}
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex gap-0">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        {activeTab === 'PDF' ? (
          <PDFTab />
        ) : activeTab === 'Purchase Orders' ? (
          <PurchaseOrdersTab poNextNumber={poNextNumber} poNumberLocked={poNumberLocked} />
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm px-8 py-7">
            {activeTab === 'Account' && <AccountTab />}
            {activeTab === 'Shipping' && <ShipmentSettingsTab />}
            {activeTab === 'Emails' && <EmailAlertsTab firstEmail={{ title: 'New PO Order', content: <EmailTab /> }} />}
            {activeTab === 'Scheduler' && <SchedulerTab showJobs={showScheduler} />}
            {activeTab === 'Users'           && <UsersTab />}
          </div>
        )}

      </div>
    </AppLayout>
  );
}
