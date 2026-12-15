// /src/app/api/account/route.js — Settings -> Account: the store's name, colors and which logos it has
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { getTenantId } from '@/lib/tenants';
import { logError } from '@/lib/logError';
import { THEME_KEYS, THEME_DEFAULTS, normalizeHex } from '@/lib/branding';
import { hasTenantLogo } from '@/lib/tenantLogo';

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';
const FIELDS = { accent: 'Static text and button color', header_text: 'Header link color', header_bg: 'Header color' };

async function view(tenantId) {
  const [{ data: t }, { data: rows }, email, header] = await Promise.all([
    supabase.from('tenants').select('shop_name, shop_domain, installed_at').eq('id', tenantId).maybeSingle(),
    supabase.from('settings').select('key, value').eq('tenant_id', tenantId).in('key', Object.values(THEME_KEYS)),
    hasTenantLogo(tenantId, 'email'), hasTenantLogo(tenantId, 'header'),
  ]);
  const v = Object.fromEntries((rows ?? []).map((r) => [r.key, r.value]));
  return {
    store_name: t?.shop_name ?? '', shop_domain: t?.shop_domain ?? '', installed_at: t?.installed_at ?? null,
    colors: Object.fromEntries(Object.entries(THEME_KEYS).map(([k, key]) => [k, normalizeHex(v[key]) ?? ''])),
    defaults: THEME_DEFAULTS, has_email_logo: email, has_header_logo: header,
  };
}

export async function GET(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try { tenantId = await getTenantId(request); return NextResponse.json(await view(tenantId)); }
  catch (err) { await logError({ source: 'api/account/GET', error: err, tenantId }); return NextResponse.json({ error: err.message }, { status: 500 }); }
}

export async function POST(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const b = await request.json();
    if ('store_name' in b) {
      const name = String(b.store_name ?? '').trim().replace(/\s+/g, ' ');
      if (!name || name.length > 100) return NextResponse.json({ error: 'Enter a store name (up to 100 characters).' }, { status: 422 });
      const { error } = await supabase.from('tenants').update({ shop_name: name, updated_at: new Date().toISOString() }).eq('id', tenantId);
      if (error) throw error;
    }
    if (b.colors) {
      const rows = [];
      for (const [k, key] of Object.entries(THEME_KEYS)) {
        if (!(k in b.colors)) continue;
        const raw = String(b.colors[k] ?? '').trim();
        const hex = raw === '' ? '' : normalizeHex(raw);
        if (hex === null) return NextResponse.json({ error: `${FIELDS[k]}: enter a hex color such as #155dfc.` }, { status: 422 });
        rows.push({ tenant_id: tenantId, key, value: hex, updated_at: new Date().toISOString() });
      }
      if (rows.length) { const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'tenant_id,key' }); if (error) throw error; }
    }
    return NextResponse.json({ success: true, ...(await view(tenantId)) });
  } catch (err) {
    await logError({ source: 'api/account/POST', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
