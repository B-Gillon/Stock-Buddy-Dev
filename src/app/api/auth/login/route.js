// /src/app/api/auth/login/route.js
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { verifyPassword, fakeVerify } from '@/lib/auth/password';
import { signedInResponse } from '@/lib/auth/session-cookie';
import { shopDomainFromHandle } from '@/lib/auth/storeHandle';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const BAD = () => NextResponse.json({ error: 'Incorrect email or password.' }, { status: 401 });

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password || password.length > 200) return BAD();

  // Signing in from a store's own page (/login/<store>) only looks at that store's accounts. From the plain /login page
  // every account with this email is a candidate (the same email can have an account in more than one store).
  let storeTenantId = null;
  if (body.store) {
    const domain = shopDomainFromHandle(body.store);
    const { data: t } = domain ? await supabase.from('tenants').select('id').eq('shop_domain', domain).maybeSingle() : { data: null };
    if (!t) { await fakeVerify(); return BAD(); }
    storeTenantId = t.id;
  }
  let q = supabase
    .from('app_users')
    .select('id, tenant_id, email, role, supplier_id, password_hash, status, failed_attempts, locked_until, tenant:tenants ( shop_domain, shop_name )')
    .eq('email', email);
  if (storeTenantId) q = q.eq('tenant_id', storeTenantId);
  const { data: found } = await q;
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

  // Right password for accounts in several stores, and no store page to say which: point them to their store's own link
  if (matches.length > 1) {
    return NextResponse.json({ error: 'This email is used in more than one store. Sign in from the link your store gave you.' }, { status: 409 });
  }
  const user = matches[0];

  const tenant = Array.isArray(user.tenant) ? user.tenant[0] : user.tenant;
  if (!tenant?.shop_domain) return BAD();

  await supabase.from('app_users')
    .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
    .eq('id', user.id);

  return signedInResponse(user, tenant.shop_domain);
}
