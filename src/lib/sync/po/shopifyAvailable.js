// Adds received/put-away stock to Shopify's available quantity at a PO's ship-to location.
// All-or-nothing: every item is checked first, and if one update fails the earlier ones are reversed.
import { resolveShopifyCredentials, getShopifyLocationId, adjustShopifyAvailable, getShopifyInventoryLevel } from "./poSyncHelpers";

export async function reversePushes(creds, locId, pushed) {
  for (const p of pushed) {
    try { await adjustShopifyAvailable(creds, p.itemId, locId, -p.delta); }
    catch (e) { console.error("[shopify available] could not reverse", p.itemId, e.message); }
  }
}

/**
 * @param plan [{ lineId, label, itemId, delta }]  (delta > 0)
 * @returns { ok:true, pushed, creds, locId } | { ok:false, error, status }
 */
export async function pushAvailableToShopify({ tenantId, po, plan }) {
  const pushed = [];
  if (!plan.length) return { ok: true, pushed, creds: null, locId: null };
  let creds, locId;
  try {
    creds = await resolveShopifyCredentials(tenantId);
    locId = await getShopifyLocationId(po.ship_to_location_id, tenantId);
  } catch (e) { return { ok: false, status: 502, error: `Shopify could not be reached: ${e.message}. Nothing was changed.` }; }
  for (const p of plan) {
    let level;
    try { level = await getShopifyInventoryLevel(creds, p.itemId, locId); }
    catch (e) { return { ok: false, status: 502, error: `${p.label}: could not check Shopify (${e.message}). Nothing was changed.` }; }
    if (!level) return { ok: false, status: 409, error: `${p.label} is not stocked at this PO's location in Shopify. Nothing was changed.` };
  }
  for (const p of plan) {
    try { await adjustShopifyAvailable(creds, p.itemId, locId, p.delta); pushed.push(p); }
    catch (e) {
      await reversePushes(creds, locId, pushed);
      return { ok: false, status: 502, error: `${p.label}: Shopify rejected the update (${e.message}). Nothing was changed.` };
    }
  }
  return { ok: true, pushed, creds, locId };
}
