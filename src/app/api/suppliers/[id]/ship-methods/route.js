// Suppliers -> Shipping -> Ship Methods: which of the store's methods this supplier can use, and its default.
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { getTenantId } from '@/lib/tenants';
import { logError } from '@/lib/logError';

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';

async function view(tenantId, supplierId) {
  const [{ data: all }, { data: mine }] = await Promise.all([
    supabase.from('ship_methods').select('id, name, description').eq('tenant_id', tenantId).order('name'),
    supabase.from('supplier_ship_methods').select('ship_method_id, is_default').eq('tenant_id', tenantId).eq('supplier_id', supplierId),
  ]);
  const by = new Map((mine ?? []).map((r) => [r.ship_method_id, r]));
  return (all ?? []).map((m) => ({ ...m, associated: by.has(m.id), isDefault: !!by.get(m.id)?.is_default }));
}

async function ownSupplier(id, tenantId) {
  const { data } = await supabase.from('suppliers').select('id').eq('id', id).eq('tenant_id', tenantId).maybeSingle();
  return !!data;
}

export async function GET(request, { params }) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const { id } = await params;
    if (!(await ownSupplier(id, tenantId))) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
    return NextResponse.json({ methods: await view(tenantId, id) });
  } catch (err) {
    await logError({ source: 'api/suppliers/[id]/ship-methods/GET', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST { ids: [ship method ids], defaultId }
export async function POST(request, { params }) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const { id } = await params;
    if (!(await ownSupplier(id, tenantId))) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
    const b = await request.json();
    const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [])];
    const { data: valid } = await supabase.from('ship_methods').select('id').eq('tenant_id', tenantId).in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
    const validIds = new Set((valid ?? []).map((m) => m.id));
    if (ids.some((i) => !validIds.has(i))) return NextResponse.json({ error: 'A ship method was not found.' }, { status: 422 });
    if (b.defaultId && !validIds.has(b.defaultId)) return NextResponse.json({ error: 'The default must be one of the selected methods.' }, { status: 422 });

    // Replace this supplier's list: take off the ones no longer selected, then save the rest (clear defaults first so only one is set)
    const { data: current } = await supabase.from('supplier_ship_methods').select('ship_method_id').eq('tenant_id', tenantId).eq('supplier_id', id);
    const drop = (current ?? []).map((r) => r.ship_method_id).filter((m) => !validIds.has(m));
    if (drop.length) {
      const { error } = await supabase.from('supplier_ship_methods').delete().eq('supplier_id', id).in('ship_method_id', drop);
      if (error) throw error;
    }
    await supabase.from('supplier_ship_methods').update({ is_default: false }).eq('supplier_id', id);
    if (ids.length) {
      const rows = ids.map((m) => ({ tenant_id: tenantId, supplier_id: id, ship_method_id: m, is_default: m === b.defaultId }));
      const { error } = await supabase.from('supplier_ship_methods').upsert(rows, { onConflict: 'supplier_id,ship_method_id' });
      if (error) throw error;
    }
    return NextResponse.json({ success: true, methods: await view(tenantId, id) });
  } catch (err) {
    await logError({ source: 'api/suppliers/[id]/ship-methods/POST', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
