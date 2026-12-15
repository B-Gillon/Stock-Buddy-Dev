// /src/app/api/auth/login/route.js
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { verifyPassword, fakeVerify } from '@/lib/auth/password';
import { signedInResponse } from '@/lib/auth/session-cookie';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const BAD = () => NextResponse.json({ error: 'Incorrect email or password.' }, { status: 401 });

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password || password.length > 200) return BAD();

  // The same email can have an account in more than one store: every account with this email is a candidate
  const { data: found } = await supabase
    .from('app_users')
    .select('id, tenant_id, email, role, supplier_id, password_hash, status, failed_attempts, locked_until, tenant:tenants ( shop_domain, shop_name )')
    .eq('email', email);
  const candidates = (found ?? []).filter((u) => u.password_hash && u.status === 'active');
  if (!candidates.length) { await fakeVerify(); return BAD(); }

  const open = candidates.filter((u) => !(u.locked_until && new Date(u.locked_until) > new Date()));
  if (!open.length) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes, or reset your password.' }, { status: 429 });
  }

  const matches = [];
  for (const u of open) if (await verifyPassword(password, u.password_hash)) matches.push(u);

  if (!matches.length) {
    for (const u of open) {
      const fails = (u.failed_attempts ?? 0) + 1;
      await supabase.from('app_users').update(fails >= MAX_FAILS
        ? { failed_attempts: 0, locked_until: new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() }
        : { failed_attempts: fails }).eq('id', u.id);
    }
    return BAD();
  }

  // Right password for accounts in several stores: ask which one (only after the password has been checked)
  let user = matches[0];
  if (matches.length > 1) {
    const chosen = matches.find((u) => u.id === body.user_id);
    if (!chosen) {
      return NextResponse.json({
        choose_store: true,
        stores: matches.map((u) => { const t = Array.isArray(u.tenant) ? u.tenant[0] : u.tenant; return { user_id: u.id, name: t?.shop_name || t?.shop_domain || 'Store' }; }),
      }, { status: 200 });
    }
    user = chosen;
  }

  const tenant = Array.isArray(user.tenant) ? user.tenant[0] : user.tenant;
  if (!tenant?.shop_domain) return BAD();

  await supabase.from('app_users')
    .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
    .eq('id', user.id);

  return signedInResponse(user, tenant.shop_domain);
}
