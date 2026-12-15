// /src/app/api/purchase-orders/[id]/release-check/route.js
// Can this PO be released? Only if its supplier has a way to be sent it.
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { getTenantId } from '@/lib/tenants';
import { supplierCanReceivePO, NO_DELIVERY_MESSAGE } from '@/lib/poDelivery';
import { logError } from '@/lib/logError';

export async function GET(request, { params }) {
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const { id } = await params;
    const { data: po } = await supabase.from('purchase_orders').select('supplier_id').eq('tenant_id', tenantId).eq('id', id).maybeSingle();
    if (!po) return NextResponse.json({ ok: false, error: 'PO not found' }, { status: 404 });
    if (await supplierCanReceivePO(tenantId, po.supplier_id)) return NextResponse.json({ ok: true });
    return NextResponse.json({ ok: false, code: 'no_delivery_method', error: NO_DELIVERY_MESSAGE });
  } catch (err) {
    await logError({ source: 'api/purchase-orders/[id]/release-check', error: err, tenantId });
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
