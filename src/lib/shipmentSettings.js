// /src/lib/shipmentSettings.js — the retailer's shipment field settings (server only)
import { supabase } from '@/lib/supabaseClient';
import { normalizeConfig, applySupplierOverrides } from '@/lib/shipmentFields';
import { loadSupplierShipMethods } from '@/lib/shipMethods';

// With a supplierId, that supplier's visibility overrides (Suppliers -> Shipping tab) are applied.
export async function loadShipmentConfig(tenantId, supplierId = null) {
  const { data } = await supabase.from('shipment_field_settings').select('config').eq('tenant_id', tenantId).maybeSingle();
  const config = normalizeConfig(data?.config);
  if (!supplierId) return config;
  const { data: sup } = await supabase.from('suppliers').select('shipping_field_overrides, enforce_valid_sscc').eq('id', supplierId).eq('tenant_id', tenantId).maybeSingle();
  const out = applySupplierOverrides(config, sup?.shipping_field_overrides, sup?.enforce_valid_sscc);
  // The ship methods this supplier can choose from ([{ name, isDefault }]; empty = free text)
  out.shipMethods = await loadSupplierShipMethods(tenantId, supplierId);
  return out;
}

export async function saveShipmentConfig(tenantId, raw) {
  const config = normalizeConfig(raw);
  const { error } = await supabase.from('shipment_field_settings')
    .upsert({ tenant_id: tenantId, config, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });
  if (error) throw error;
  return config;
}
