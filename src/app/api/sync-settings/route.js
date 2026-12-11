// Retailer-side API for sync settings (currently: Max variants per product)
import { NextResponse } from 'next/server';
import { getTenantId } from '@/lib/tenants';
import { supabase } from '@/lib/supabaseClient';
import { logError } from '@/lib/logError';
import {
  getMaxVariantsPerProduct,
  MAX_VARIANTS_MIN,
  MAX_VARIANTS_MAX,
} from '@/lib/sync/syncSettings';

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';

export async function GET(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const maxVariantsPerProduct = await getMaxVariantsPerProduct(tenantId);
    return NextResponse.json({ maxVariantsPerProduct, min: MAX_VARIANTS_MIN, max: MAX_VARIANTS_MAX });
  } catch (err) {
    await logError({ source: 'api/sync-settings/GET', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const body = await request.json();
    const value = Number(body?.maxVariantsPerProduct);
    if (!Number.isInteger(value) || value < MAX_VARIANTS_MIN || value > MAX_VARIANTS_MAX) {
      return NextResponse.json(
        { error: `Enter a whole number from ${MAX_VARIANTS_MIN} to ${MAX_VARIANTS_MAX}.` },
        { status: 400 }
      );
    }
    const { error } = await supabase.from('sync_settings')
      .upsert({ tenant_id: tenantId, max_variants_per_product: value, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });
    if (error) throw error;
    return NextResponse.json({ maxVariantsPerProduct: value });
  } catch (err) {
    await logError({ source: 'api/sync-settings/PUT', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
