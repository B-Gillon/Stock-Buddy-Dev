// /src/lib/auth/session-cookie.js
// Helpers for API routes that start or end a website session.
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, createSessionValue, sessionCookieOptions } from '@/lib/auth/session';
import { handleFromShopDomain } from '@/lib/auth/storeHandle';

// Remembers which store's sign-in page to return to after sign-out or an expired session (not a secret, not used for access)
export const LAST_STORE_COOKIE = 'sb-store';

export const homeFor = (role) => (role === 'supplier' ? '/supplier-portal' : '/dashboard');

/** JSON response that also signs the user in. */
export function signedInResponse(user, shopDomain) {
  const res = NextResponse.json({ success: true, redirect: homeFor(user.role) });
  res.cookies.set(SESSION_COOKIE, createSessionValue({
    uid: user.id, tid: user.tenant_id, shop: shopDomain, role: user.role, sid: user.supplier_id ?? null,
  }), sessionCookieOptions);
  res.cookies.set(LAST_STORE_COOKIE, handleFromShopDomain(shopDomain), { secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 });
  return res;
}
