// /src/lib/platformAdmin.js
// The background scheduler is shared by every store (one schedule runs the jobs for all of them), so only the
// platform operator may see or change it. The operator is the store(s) named in PLATFORM_ADMIN_SHOPS
// (comma-separated shop domains); when that is not set, it is the first store that installed the app.
import { supabase } from '@/lib/supabaseClient';

export async function isPlatformAdmin(tenantId) {
  if (!tenantId) return false;
  const { data: me } = await supabase.from('tenants').select('shop_domain').eq('id', tenantId).maybeSingle();
  if (!me) return false;
  const listed = String(process.env.PLATFORM_ADMIN_SHOPS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (listed.length) return listed.includes(String(me.shop_domain).toLowerCase());
  const { data: first } = await supabase.from('tenants').select('id').order('created_at', { ascending: true }).limit(1).maybeSingle();
  return first?.id === tenantId;
}
