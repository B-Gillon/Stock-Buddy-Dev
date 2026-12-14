// "Mixed Locations Allowed" check for bin locations (a per-location setting).
// When off: no bin shared by two SKUs, and no bin that already holds inventory at this location.
import { supabase } from "@/lib/supabaseClient";

/**
 * @param rows        [{ po_line_id, bin_location }] the bins about to be used
 * @param skuByLine   Map lineId -> SKU (or title)
 * @returns error message, or null when fine
 */
export async function mixedLocationsError({ tenantId, locationId, rows, skuByLine }) {
  const skusByBin = {};
  for (const r of rows) (skusByBin[r.bin_location] ??= new Set()).add(skuByLine.get(r.po_line_id));
  for (const [bin, skus] of Object.entries(skusByBin)) {
    if (skus.size > 1) return `Bin Location ${bin} is used for more than one SKU. Mixed locations aren't allowed.`;
  }
  const bins = Object.keys(skusByBin);
  const { data: used, error } = await supabase.from("po_line_putaways")
    .select("bin_location, qty, po:purchase_orders!po_id!inner ( ship_to_location_id )")
    .eq("tenant_id", tenantId).in("bin_location", bins).eq("po.ship_to_location_id", locationId);
  if (error) throw new Error(error.message);
  const occupied = [...new Set((used ?? []).filter((u) => (u.qty ?? 0) > 0).map((u) => u.bin_location))];
  if (occupied.length) return `Bin Location ${occupied.join(", ")} already has inventory in it. Choose an empty Bin Location (mixed locations aren't allowed).`;
  return null;
}
