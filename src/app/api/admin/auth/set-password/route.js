// /src/app/api/admin/auth/set-password/route.js — used by both the first-time and the reset link
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { consumeAdminToken, peekAdminToken } from '@/lib/auth/adminTokens';
import { hashPassword, validatePassword } from '@/lib/auth/password';
import { ADMIN_COOKIE, createAdminSessionValue, adminCookieOptions } from '@/lib/auth/adminSession';

const EXPIRED = () => NextResponse.json({ error: 'This link has expired or was already used. Ask for a new one.' }, { status: 410 });

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const { token, password } = body;
  const problem = validatePassword(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  if (!(await peekAdminToken(token))) return EXPIRED();
  const row = await consumeAdminToken(token);
  if (!row) return EXPIRED();

  const { data: admin } = await supabase.from('platform_admins').select('id, email, status').eq('id', row.admin_id).maybeSingle();
  if (!admin || admin.status === 'disabled') return NextResponse.json({ error: 'This account is not active.' }, { status: 403 });

  await supabase.from('platform_admins').update({
    password_hash: await hashPassword(password), status: 'active', failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString(),
  }).eq('id', admin.id);

  const res = NextResponse.json({ success: true, redirect: '/admin' });
  res.cookies.set(ADMIN_COOKIE, createAdminSessionValue({ aid: admin.id, email: admin.email }), adminCookieOptions);
  return res;
}
