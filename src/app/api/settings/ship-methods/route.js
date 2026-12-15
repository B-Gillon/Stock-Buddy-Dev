// Settings -> Shipping -> Ship Methods: the methods this store offers. GET list; POST add; PUT edit; DELETE remove.
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { getTenantId } from '@/lib/tenants';
import { logError } from '@/lib/logError';

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';

function clean(b) {
  const name = String(b.name ?? '').trim();
  const description = String(b.description ?? '').trim();
  const url = String(b.tracking_url ?? '').trim();
  if (!name) return { error: 'Enter a name.' };
  if (name.length > 60) return { error: 'The name can be up to 60 characters.' };
  if (description.length > 200) return { error: 'The description can be up to 200 characters.' };
  if (url) {
    let ok = false;
    try { const u = new URL(url.replaceAll('{tracking_number}', 'X')); ok = u.protocol === 'https:' || u.protocol === 'http:'; } catch { /* not a URL */ }
    if (!ok) return { error: 'The tracking URL must start with http:// or https://.' };
    if (url.length > 500) return { error: 'The tracking URL is too long.' };
  }
  return { row: { name, description: description || null, tracking_url: url || null } };
}

const dupMessage = (error) => (error?.code === '23505' ? 'A ship method with that name already exists.' : null);

export async function GET(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const { data, error } = await supabase.from('ship_methods').select('id, name, description, tracking_url').eq('tenant_id', tenantId).order('name');
    if (error) throw error;
    return NextResponse.json({ methods: data ?? [] });
  } catch (err) {
    await logError({ source: 'api/settings/ship-methods/GET', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const c = clean(await request.json());
    if (c.error) return NextResponse.json({ error: c.error }, { status: 422 });
    const { data, error } = await supabase.from('ship_methods').insert({ tenant_id: tenantId, ...c.row }).select('id, name, description, tracking_url').single();
    if (error) { const m = dupMessage(error); if (m) return NextResponse.json({ error: m }, { status: 422 }); throw error; }
    return NextResponse.json({ method: data }, { status: 201 });
  } catch (err) {
    await logError({ source: 'api/settings/ship-methods/POST', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const b = await request.json();
    const c = clean(b);
    if (c.error) return NextResponse.json({ error: c.error }, { status: 422 });
    const { data, error } = await supabase.from('ship_methods').update({ ...c.row, updated_at: new Date().toISOString() })
      .eq('id', b.id).eq('tenant_id', tenantId).select('id, name, description, tracking_url').maybeSingle();
    if (error) { const m = dupMessage(error); if (m) return NextResponse.json({ error: m }, { status: 422 }); throw error; }
    if (!data) return NextResponse.json({ error: 'Ship method not found.' }, { status: 404 });
    return NextResponse.json({ method: data });
  } catch (err) {
    await logError({ source: 'api/settings/ship-methods/PUT', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
    // Past shipments keep the method name as text, so removing a method does not change them. It is also taken off every supplier.
    const { error } = await supabase.from('ship_methods').delete().eq('id', id).eq('tenant_id', tenantId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    await logError({ source: 'api/settings/ship-methods/DELETE', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
