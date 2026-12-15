// /src/app/api/auth/forgot/route.js — always answers the same, so it can't be used to find out who has an account
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { createAuthToken } from '@/lib/auth/tokens';
import { sendPasswordLinkEmail, appUrl } from '@/lib/auth/inviteEmail';
import { shopDomainFromHandle } from '@/lib/auth/storeHandle';

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email ?? '').trim().toLowerCase();
  const done = NextResponse.json({ success: true });
  if (!email || email.length > 200) return done;

  try {
    let q = supabase
      .from('app_users').select('id, email, status, supplier_id, tenant:tenants ( shop_name )')
      .eq('email', email);
    if (body.store) {   // from a store's own page: only that store's account
      const domain = shopDomainFromHandle(body.store);
      const { data: t } = domain ? await supabase.from('tenants').select('id').eq('shop_domain', domain).maybeSingle() : { data: null };
      if (!t) return done;
      q = q.eq('tenant_id', t.id);
    }
    const { data: users } = await q;
    // The same email can have an account in more than one store: each gets its own reset link
    for (const user of users ?? []) {
      if (user.status !== 'active') continue;
      // At most one reset email a minute per account
      const { data: recent } = await supabase.from('auth_tokens').select('created_at')
        .eq('user_id', user.id).eq('purpose', 'reset_password')
        .gte('created_at', new Date(Date.now() - 60000).toISOString()).limit(1);
      if (recent?.length) continue;
      const raw = await createAuthToken(user.id, 'reset_password');
      const tenant = Array.isArray(user.tenant) ? user.tenant[0] : user.tenant;
      await sendPasswordLinkEmail({ to: user.email, link: appUrl(`/set-password/${raw}`), kind: 'reset', retailerName: tenant?.shop_name });
    }
  } catch (err) {
    console.error('[auth/forgot] failed:', err);
  }
  return done;
}
