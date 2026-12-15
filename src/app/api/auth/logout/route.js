// /src/app/api/auth/logout/route.js
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, readSessionValue } from '@/lib/auth/session';
import { signInPath } from '@/lib/auth/storeHandle';

// Answers with the signed-out user's own store sign-in page
export async function POST(request) {
  const s = readSessionValue(request.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ success: true, redirect: s?.shop ? signInPath(s.shop) : '/login' });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
