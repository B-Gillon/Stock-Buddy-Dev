import { supabase } from "@/lib/supabaseClient";
import fetchInventoryLevels, { fetchChangedInventoryLevels } from "@/lib/sync/fetchInventoryLevels";
import { inChunks } from "@/lib/sync/syncState";
import { gidToId } from "@/lib/sync/shopifyHelpers";
import fetchAllRows from "@/lib/sync/fetchAllRows";
import processInventoryLevels from "@/lib/sync/processInventoryLevels";

// since: ISO time = incremental (only levels changed since then); null = everything.
export default async function syncInventoryLevels(credentials = {}, tenantId, { since = null } = {}) {
  if (!tenantId) throw new Error("syncInventoryLevels requires a tenantId");

  // Fetch locations scoped to this tenant only
  const { data: locations, error: locationError } = await supabase
    .from("locations")
    .select("id, shopify_location_id")
    .eq("tenant_id", tenantId);

  if (locationError) {
    throw new Error(`Failed to fetch locations: ${locationError.message}`);
  }

  const locationMap = new Map(
    (locations ?? []).map((l) => [l.shopify_location_id, l.id])
  );

  const rawLevels = since
    ? await fetchChangedInventoryLevels(credentials, (locations ?? []).map((l) => `gid://shopify/Location/${l.shopify_location_id}`), since)
    : await fetchInventoryLevels(credentials);
  if (since && rawLevels.length === 0) return { count: 0 };

  // Inventory items of this tenant: all of them for a full sync, only the ones that changed otherwise
  let inventoryItems;
  try {
    if (since) {
      const ids = [...new Set(rawLevels.map((l) => gidToId(l.shopify_inventory_item_id)))];
      inventoryItems = await inChunks(ids, 100, async (chunk) => {
        const { data, error } = await supabase.from("inventory_items").select("id, shopify_inventory_item_id").eq("tenant_id", tenantId).in("shopify_inventory_item_id", chunk);
        if (error) throw error;
        return data;
      });
    } else {
      inventoryItems = await fetchAllRows(() =>
        supabase.from("inventory_items").select("id, shopify_inventory_item_id").eq("tenant_id", tenantId).order("id")
      );
    }
  } catch (e) {
    throw new Error(`Failed to fetch inventory items: ${e.message}`);
  }

  const inventoryItemMap = new Map(
    (inventoryItems ?? []).map((i) => [i.shopify_inventory_item_id, i.id])
  );

  const processed = processInventoryLevels(rawLevels, inventoryItemMap, locationMap, tenantId);

  if (processed.length === 0) return { count: 0 };

  for (let i = 0; i < processed.length; i += 1000) {
    const { error: upsertError } = await supabase
      .from("inventory_levels")
      .upsert(processed.slice(i, i + 1000), {
        onConflict:       "inventory_item_id,location_id",
        ignoreDuplicates: false,
      });

    if (upsertError) {
      throw new Error(`Failed to upsert inventory levels: ${upsertError.message}`);
    }
  }

  await supabase.from("sync_status").upsert(
    { sync_type: "inventory_levels", last_synced_at: new Date().toISOString(), tenant_id: tenantId },
    { onConflict: "sync_type,tenant_id" }
  );

  return { count: processed.length };
}
