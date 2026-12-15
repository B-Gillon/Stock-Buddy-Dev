// Ship Methods (server only): the methods a supplier may choose when creating a shipment.
import { supabase } from '@/lib/supabaseClient';

/** [{ name, code, isDefault }] for one supplier, default first. Empty when the supplier has none set up. */
export async function loadSupplierShipMethods(tenantId, supplierId) {
  const { data } = await supabase.from('supplier_ship_methods')
    .select('is_default, code, ship_method:ship_methods ( name )')
    .eq('tenant_id', tenantId).eq('supplier_id', supplierId);
  return (data ?? [])
    .map((r) => ({ name: (Array.isArray(r.ship_method) ? r.ship_method[0] : r.ship_method)?.name, code: r.code ?? '', isDefault: !!r.is_default }))
    .filter((m) => m.name)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));
}

/** The tracking page for a shipment's method, or null. {tracking_number} in the URL is replaced with the number. */
export function trackingLink(urlTemplate, trackingNumber) {
  if (!urlTemplate) return null;
  if (urlTemplate.includes('{tracking_number}')) return trackingNumber ? urlTemplate.replaceAll('{tracking_number}', encodeURIComponent(trackingNumber)) : null;
  return urlTemplate;
}
