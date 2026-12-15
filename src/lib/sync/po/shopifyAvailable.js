// Adds received/put-away stock to Shopify's available quantity at a PO's ship-to location.
// All-or-nothing: every item is checked first, and if one update fails the earlier ones are reversed.
// A request that fails in transit may still have been applied by Shopify, so after a failure the
// item's quantity is read back before deciding whether it needs reversing.
import { resolveShopifyCredentials, getShopifyLocationId, adjustShopifyAvailable, getShopifyInventoryLevel } from "./poSyncHelpers";
import { logError } from "@/lib/logError";

/** The reference Shopify shows next to each adjustment in the item's inventory history. */
export const poReferenceUri = (po) => `stockbuddy://purchase-order/${encodeURIComponent(po?.po_number ?? po?.id ?? "")}`;

/**
 * Reverses earlier pushes. A reversal that fails is written to the Errors list (it means Shopify
 * is higher than Stock Buddy by that amount) and returned so the caller can say so.
 * @param ctx { tenantId, poId }
 */
export async function reversePushes(creds, locId, pushed, ctx = {}) {
  const failed = [];
  for (const p of pushed) {
    try { await adjustShopifyAvailable(creds, p.itemId, locId, -p.delta); }
    catch (e) {
      failed.push({ ...p, error: e.message });
      console.error("[shopify available] could not reverse", p.itemId, e.message);
      await logError({
        source: "shopifyAvailable/reverse",
        error: new Error(`Could not undo a Shopify quantity change (${p.label ?? p.itemId}: ${p.delta > 0 ? "+" : ""}${p.delta} should be taken back out): ${e.message}`),
        tenantId: ctx.tenantId ?? null,
        context: { poId: ctx.poId, itemId: p.itemId, delta: p.delta },
      });
    }
  }
  return failed;
}

const reverseNote = (failed) => failed.length
  ? ` Undoing ${failed.length} earlier change${failed.length === 1 ? "" : "s"} in Shopify also failed; see the Errors list.`
  : "";

/**
 * @param plan [{ lineId, label, itemId, delta }]  (delta > 0)
 * @returns { ok:true, pushed, creds, locId } | { ok:false, error, status }
 */
export async function pushAvailableToShopify({ tenantId, po, plan }) {
  const pushed = [];
  if (!plan.length) return { ok: true, pushed, creds: null, locId: null };
  const ctx = { tenantId, poId: po?.id };
  let creds, locId;
  try {
    creds = await resolveShopifyCredentials(tenantId);
    locId = await getShopifyLocationId(po.ship_to_location_id, tenantId);
  } catch (e) { return { ok: false, status: 502, error: `Shopify could not be reached: ${e.message}. Nothing was changed.` }; }
  const before = new Map();
  for (const p of plan) {
    let level;
    try { level = await getShopifyInventoryLevel(creds, p.itemId, locId); }
    catch (e) { return { ok: false, status: 502, error: `${p.label}: could not check Shopify (${e.message}). Nothing was changed.` }; }
    if (!level) return { ok: false, status: 409, error: `${p.label} is not stocked at this PO's location in Shopify. Nothing was changed.` };
    before.set(p.lineId, level.available);
  }
  const referenceDocumentUri = poReferenceUri(po);
  for (const p of plan) {
    try { await adjustShopifyAvailable(creds, p.itemId, locId, p.delta, { referenceDocumentUri }); pushed.push(p); }
    catch (e) {
      // The answer may have been lost after Shopify applied the change: read the quantity back.
      let applied = null;
      try {
        const now = await getShopifyInventoryLevel(creds, p.itemId, locId);
        applied = now ? now.available === before.get(p.lineId) + p.delta : null;
      } catch { applied = null; }
      if (applied === true) { pushed.push(p); continue; }          // it did go through: carry on
      const failed = await reversePushes(creds, locId, pushed, ctx);
      if (applied === null) {
        await logError({ source: "shopifyAvailable/unknown", error: new Error(`${p.label}: could not confirm whether Shopify applied +${p.delta} (${e.message}). Check its available quantity in Shopify.`), tenantId, context: { poId: po?.id, itemId: p.itemId, delta: p.delta } });
        return { ok: false, status: 502, error: `${p.label}: Shopify did not confirm the update (${e.message}), so its result is unknown. Check this item's available quantity in Shopify. Nothing was recorded.${reverseNote(failed)}` };
      }
      return { ok: false, status: 502, error: `${p.label}: Shopify rejected the update (${e.message}). Nothing was changed.${reverseNote(failed)}` };
    }
  }
  return { ok: true, pushed, creds, locId };
}
