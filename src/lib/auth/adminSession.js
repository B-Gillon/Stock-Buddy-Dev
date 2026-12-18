// /src/lib/auth/adminSession.js
// Signed cookie for the master admin (the platform operator). Separate from the store sign-in cookie (sb-session):
// it uses its own cookie name and its own signing key label, so a retailer or supplier cookie can never pass as an admin one.
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

export const ADMIN_COOKIE = 'sb-admin';
export const ADMIN_TTL_SECONDS = 60 * 60 * 8; // 8 hours

function getKey() {
  const secret = process.env.SESSION_SECRET || process.env.SHOPIFY_API_SECRET;
  if (!secret) throw new Error('No session signing key (set SESSION_SECRET).');
  return Buffer.from(hkdfSync('sha256', secret, 'stock-buddy', 'admin-session-cookies', 32));
}
const sign = (text) => createHmac('sha256', getKey()).update(text).digest('base64url');

/** @param {{aid:string, email:string}} p */
export function createAdminSessionValue(p, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ aid: p.aid, email: p.email, kind: 'admin', exp: Math.floor(now / 1000) + ADMIN_TTL_SECONDS })).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** Returns the payload, or null if missing, forged or expired. */
export function readAdminSessionValue(value, now = Date.now()) {
  try {
    const [body, sig, extra] = String(value ?? '').split('.');
    if (!body || !sig || extra !== undefined) return null;
    const a = Buffer.from(sig); const b = Buffer.from(sign(body));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (p?.kind !== 'admin' || !p.aid || !p.exp || p.exp * 1000 < now) return null;
    return p;
  } catch {
    return null;
  }
}

export const adminCookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: ADMIN_TTL_SECONDS };
