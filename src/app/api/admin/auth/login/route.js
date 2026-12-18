// /src/app/api/admin/auth/login/route.js — master admin sign-in (not tied to any store)
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { verifyPassword, fakeVerify } from '@/lib/auth/password';
import { ADMIN_COOKIE, createAdminSessionValue, adminCookieOptions } from '@/lib/auth/adminSession';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const BAD = () => NextResponse.json({ error: 'Incorrect email or password.' }, { status: 401 });

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password || password.length > 200) return BAD();

  const { data: admin } = await supabase.from('platform_admins')
    .select('id, email, password_hash, status, failed_attempts, locked_until').eq('email', email).maybeSingle();
  if (!admin || !admin.password_hash || admin.status !== 'active') { await fakeVerify(); return BAD(); }

  if (admin.locked_until && new Date(admin.locked_until) > new Date()) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes, or reset your password.' }, { status: 429 });
  }

  if (!(await verifyPassword(password, admin.password_hash))) {
    const fails = (admin.failed_attempts ?? 0) + 1;
    await supabase.from('platform_admins').update(fails >= MAX_FAILS
      ? { failed_attempts: 0, locked_until: new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() }
      : { failed_attempts: fails }).eq('id', admin.id);
    return BAD();
  }

  await supabase.from('platform_admins')
    .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() }).eq('id', admin.id);

  const res = NextResponse.json({ success: true, redirect: '/admin' });
  res.cookies.set(ADMIN_COOKIE, createAdminSessionValue({ aid: admin.id, email: admin.email }), adminCookieOptions);
  return res;
}
