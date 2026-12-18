'use client';
// Forms for the master admin sign-in pages.
import { useState } from 'react';
import { inputClass, buttonClass } from '@/app/components/AuthShell';

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export function AdminLoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { ok, json } = await post('/api/admin/auth/login', { email, password });
      if (ok && json.redirect) { window.location.href = json.redirect; return; }
      setError(json.error || 'Could not sign in. Please try again.');
    } catch { setError('Could not reach the server. Please try again.'); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700">Email</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-gray-700">Password</label>
        <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy || !email || !password} className={buttonClass}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <div className="text-sm"><a href="/admin/forgot" className="text-blue-600 hover:underline">Set up or reset password</a></div>
    </form>
  );
}

export function AdminForgotForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { ok } = await post('/api/admin/auth/forgot', { email });
      if (ok) { setSent(true); setBusy(false); return; }
      setError('Something went wrong. Please try again.');
    } catch { setError('Could not reach the server. Please try again.'); }
    setBusy(false);
  }
  if (sent) {
    return <p className="text-sm text-gray-700">If that email is registered as an admin, a link is on its way. It works once.</p>;
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700">Admin email</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy || !email} className={buttonClass}>{busy ? 'Sending…' : 'Email me a link'}</button>
      <div className="text-sm"><a href="/admin/login" className="text-blue-600 hover:underline">Back to sign in</a></div>
    </form>
  );
}

export function AdminSetPasswordForm({ token }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (pw !== pw2) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      const { ok, json } = await post('/api/admin/auth/set-password', { token, password: pw });
      if (ok && json.redirect) { window.location.href = json.redirect; return; }
      setError(json.error || 'Something went wrong. Please try again.');
    } catch { setError('Could not reach the server. Please try again.'); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="pw" className="block text-sm font-medium text-gray-700">New password</label>
        <input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} />
        <p className="mt-1 text-xs text-gray-500">At least 10 characters, with a letter and a number.</p>
      </div>
      <div>
        <label htmlFor="pw2" className="block text-sm font-medium text-gray-700">Confirm password</label>
        <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy || !pw || !pw2} className={buttonClass}>{busy ? 'Saving…' : 'Save password and sign in'}</button>
    </form>
  );
}

export function AdminSignOutButton() {
  const [busy, setBusy] = useState(false);
  async function out() {
    setBusy(true);
    try { const { json } = await post('/api/admin/auth/logout', {}); window.location.href = json.redirect || '/admin/login'; }
    catch { setBusy(false); }
  }
  return <button type="button" onClick={out} disabled={busy} className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60">{busy ? 'Signing out…' : 'Sign out'}</button>;
}
