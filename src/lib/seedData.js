// Seed data created for a store the first time the app is installed.
import { supabase } from "@/lib/supabaseClient";

export const SEED_SUPPLIER_NUMBER = "seed01";

/** Creates the "Seed Data Supplier" for a new store. Safe to call again: does nothing if it already exists. */
export async function seedNewTenant(tenantId) {
  const { data: existing } = await supabase.from("suppliers").select("id")
    .eq("tenant_id", tenantId).eq("supplier_number", SEED_SUPPLIER_NUMBER).maybeSingle();
  if (existing) return;

  const { data: supplier, error } = await supabase.from("suppliers").insert({
    tenant_id: tenantId,
    supplier_name: "Seed Data Supplier", supplier_number: SEED_SUPPLIER_NUMBER, company_name: "Seed Co.",
    contact_name: "Johnny B. Seeds", contact_email: "johnny@seedco.com", website: "https://seedco.com",
    phone: "(919) 555-0100", phone_toll_free: "(800) 555-0100", fax: "(919) 555-0101",
    currency: "USD", lead_days: 10,
    // Shipping controls: only PRO/Tracking# and Supplier Shipment Reference are on
    shipping_field_overrides: { tracking_number: true, supplier_reference: true, packing_slip_number: false, supplier_carton_id: false, carton_tracking: false },
  }).select("id").single();
  if (error) throw new Error(`Seed supplier: ${error.message}`);

  const { error: addrErr } = await supabase.from("supplier_addresses").insert({
    tenant_id: tenantId, supplier_id: supplier.id, address_type: "primary",
    address1: "100 Seed Way", city: "Raleigh", state_province: "NC", postal_code: "27601", country: "US",
  });
  if (addrErr) throw new Error(`Seed supplier address: ${addrErr.message}`);

  const { error: txErr } = await supabase.from("supplier_transmission_settings")
    .upsert({ tenant_id: tenantId, supplier_id: supplier.id, ack_required: true }, { onConflict: "supplier_id" });
  if (txErr) throw new Error(`Seed supplier acknowledgement: ${txErr.message}`);
}
