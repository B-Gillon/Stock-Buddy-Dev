// /src/app/api/admin/auth/forgot/route.js — emails a set-up / reset link to a registered admin.
// Always answers the same, so it can't be used to find out who is an admin.
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { createAdminToken } from '@/lib/auth/adminTokens';
import { sendAdminLinkEmail } from '@/lib/auth/adminEmail';
import { appUrl } from '@/lib/auth/inviteEmail';

export async function POST(request) {
  let body; try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email ?? '').trim().toLowerCase();
  const done = NextResponse.json({ success: true });
  if (!email || email.length > 200) return done;
  try {
    const { data: admin } = await supabase.from('platform_admins').select('id, email, status').eq('email', email).maybeSingle();
    if (!admin || admin.status === 'disabled') return done;
    // At most one email a minute per account
    const { data: recent } = await supabase.from('platform_admin_tokens').select('created_at')
      .eq('admin_id', admin.id).gte('created_at', new Date(Date.now() - 60000).toISOString()).limit(1);
    if (recent?.length) return done;
    const purpose = admin.status === 'invited' ? 'set_password' : 'reset_password';
    const raw = await createAdminToken(admin.id, purpose);
    await sendAdminLinkEmail({ to: admin.email, link: appUrl(`/admin/set-password/${raw}`), kind: purpose === 'set_password' ? 'invite' : 'reset' });
  } catch (err) {
    console.error('[admin/auth/forgot] failed:', err);
  }
  return done;
}
