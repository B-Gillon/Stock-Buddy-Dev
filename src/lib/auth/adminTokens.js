// /src/lib/auth/adminTokens.js
// One-time links for setting or resetting a master admin password. Only the token's SHA-256 hash is stored.
// Older unused links are marked used (never deleted).
import { createHash, randomBytes } from 'node:crypto';
import { supabase } from '@/lib/supabaseClient';

const hash = (raw) => createHash('sha256').update(raw).digest('hex');
export const ADMIN_TOKEN_TTL_HOURS = { set_password: 24, reset_password: 1 };

export async function createAdminToken(adminId, purpose) {
  const now = new Date().toISOString();
  await supabase.from('platform_admin_tokens').update({ used_at: now }).eq('admin_id', adminId).eq('purpose', purpose).is('used_at', null);
  const raw = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + ADMIN_TOKEN_TTL_HOURS[purpose] * 3600 * 1000).toISOString();
  const { error } = await supabase.from('platform_admin_tokens').insert({ admin_id: adminId, token_hash: hash(raw), purpose, expires_at: expires });
  if (error) throw error;
  return raw;
}

export async function peekAdminToken(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 200) return null;
  const { data } = await supabase.from('platform_admin_tokens').select('*').eq('token_hash', hash(raw)).maybeSingle();
  if (!data || data.used_at || new Date(data.expires_at) < new Date()) return null;
  return data;
}

export async function consumeAdminToken(raw) {
  const row = await peekAdminToken(raw);
  if (!row) return null;
  const { data } = await supabase.from('platform_admin_tokens')
    .update({ used_at: new Date().toISOString() }).eq('id', row.id).is('used_at', null).select('*').maybeSingle();
  return data ?? null;
}
