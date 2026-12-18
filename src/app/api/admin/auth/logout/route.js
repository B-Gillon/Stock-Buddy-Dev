// /src/app/api/admin/auth/logout/route.js
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/auth/adminSession';

export async function POST() {
  const res = NextResponse.json({ success: true, redirect: '/admin/login' });
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
