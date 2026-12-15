import { supabase } from "@/lib/supabaseClient";
import fetchInventoryItems from "@/lib/sync/fetchInventoryItems";
import fetchAllRows from "@/lib/sync/fetchAllRows";
import processInventoryItems from "@/lib/sync/processInventoryItems";
import { inChunks } from "@/lib/sync/syncState";
import { gidToId } from "@/lib/sync/shopifyHelpers";

// since: ISO time = incremental (only items changed since then); null = everything.
export default async function syncInventoryItems(credentials = {}, tenantId, { since = null } = {}) {
  if (!tenantId) throw new Error("syncInventoryItems requires a tenantId");

  const rawItems = await fetchInventoryItems(credentials, { since });
  if (since && rawItems.length === 0) return { count: 0 };

  // Variants of this tenant: all of them for a full sync, only the changed items' variants otherwise
  let variants;
  try {
    if (since) {
      const ids = [...new Set(rawItems.map((i) => i.variant?.id && gidToId(i.variant.id)).filter(Boolean))];
      variants = await inChunks(ids, 100, async (chunk) => {
        const { data, error } = await supabase.from("variants").select("id, shopify_variant_id").eq("tenant_id", tenantId).in("shopify_variant_id", chunk);
        if (error) throw error;
        return data;
      });
    } else {
      variants = await fetchAllRows(() =>
        supabase.from("variants").select("id, shopify_variant_id").eq("tenant_id", tenantId).order("id")
      );
    }
  } catch (e) {
    throw new Error(`Failed to fetch variants: ${e.message}`);
  }

  const variantMap = new Map(
    (variants ?? []).map((v) => [v.shopify_variant_id, v.id])
  );

  const processed = processInventoryItems(rawItems, variantMap, tenantId);

  if (processed.length === 0) return { count: 0 };

  for (let i = 0; i < processed.length; i += 1000) {
    const { error: upsertError } = await supabase
      .from("inventory_items")
      .upsert(processed.slice(i, i + 1000), {
        onConflict:       "tenant_id,shopify_inventory_item_id",
        ignoreDuplicates: false,
      });

    if (upsertError) {
      throw new Error(`Failed to upsert inventory items: ${upsertError.message}`);
    }
  }

  await supabase.from("sync_status").upsert(
    { sync_type: "inventory_items", last_synced_at: new Date().toISOString(), tenant_id: tenantId },
    { onConflict: "sync_type,tenant_id" }
  );

  return { count: processed.length };
}
