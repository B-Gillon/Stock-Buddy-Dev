// /src/lib/sync/runStoreSync.js
// Runs one sync for one store (used by the Sync button, the app opening, Settings -> Scheduler and the scheduled runs).
// requested: "auto" | "incremental" | "full". Returns { status, body } (the body the sync route answers with).
import { supabase } from "@/lib/supabaseClient";
import { logError } from "@/lib/logError";
import { getShopifyCredentials } from "@/lib/shopify/accessToken";
import syncProducts        from "@/lib/sync/syncProducts";
import syncVendors         from "@/lib/sync/syncVendors";
import syncLocations       from "@/lib/sync/syncLocations";
import syncInventoryItems  from "@/lib/sync/syncInventoryItems";
import syncInventoryLevels from "@/lib/sync/syncInventoryLevels";
import { planSync, claimRun, releaseRun, recordSuccess } from "@/lib/sync/syncState";
import { SHOPIFY_API_VERSION } from "@/lib/sync/shopifyHelpers";

// The store's name (used in emails to its users) is read from Shopify once and kept on the tenant. Non-fatal.
async function ensureShopName(tenantId, credentials) {
  try {
    const { data: t } = await supabase.from("tenants").select("shop_name").eq("id", tenantId).maybeSingle();
    if (t?.shop_name) return;
    const res = await fetch(`https://${credentials.shopDomain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "X-Shopify-Access-Token": credentials.accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ query: "{ shop { name } }" }),
    });
    const name = (await res.json())?.data?.shop?.name;
    if (name) await supabase.from("tenants").update({ shop_name: name }).eq("id", tenantId);
  } catch { /* the name is only a convenience */ }
}

export async function runStoreSync(tenantId, requested = "auto") {
  const results  = {};
  const errors   = [];
  const timings  = {}; // milliseconds per step
  const startedAt = Date.now();
  let lapStart = startedAt;
  const lap = (k) => { const n = Date.now(); timings[k] = n - lapStart; lapStart = n; };
  // Valid (auto-refreshed) Shopify credentials for this tenant
  let credentials;
  try {
    credentials = await getShopifyCredentials(tenantId);
  } catch (err) {
    return { status: 401, body: { success: false, error: err.message } };
  }

  // One sync at a time per store
  if (!(await claimRun(tenantId))) {
    return { status: 200, body: { success: true, skipped: true, message: "A sync is already running." } };
  }
  try {
  await ensureShopName(tenantId, credentials);
  const { mode, since, legacyFullAt } = await planSync(tenantId, requested);

  let productsChanged = null;
  try { ({ changed: productsChanged } = await syncProducts(credentials, tenantId, { since }));        results.products        = "ok"; }
  catch (err) { console.error("syncProducts failed:", err);        errors.push(`products: ${err.message}`);        results.products        = "failed"; await logError({ source: "syncProducts",        error: err, tenantId }); }
  lap("products");

  try { if (!since || productsChanged !== 0) await syncVendors(tenantId);            results.vendors         = "ok"; }
  catch (err) { console.error("syncVendors failed:", err);         errors.push(`vendors: ${err.message}`);         results.vendors         = "failed"; await logError({ source: "syncVendors",         error: err, tenantId }); }
  lap("vendors");

  try { await syncLocations(tenantId, credentials);      results.locations       = "ok"; }
  catch (err) { console.error("syncLocations failed:", err);       errors.push(`locations: ${err.message}`);       results.locations       = "failed"; await logError({ source: "syncLocations",       error: err, tenantId }); }
  lap("locations");

  try { await syncInventoryItems(credentials, tenantId, { since });  results.inventoryItems  = "ok"; }
  catch (err) { console.error("syncInventoryItems failed:", err);  errors.push(`inventoryItems: ${err.message}`);  results.inventoryItems  = "failed"; await logError({ source: "syncInventoryItems",  error: err, tenantId }); }
  lap("inventoryItems");

  try { await syncInventoryLevels(credentials, tenantId, { since }); results.inventoryLevels = "ok"; }
  catch (err) { console.error("syncInventoryLevels failed:", err); errors.push(`inventoryLevels: ${err.message}`); results.inventoryLevels = "failed"; await logError({ source: "syncInventoryLevels", error: err, tenantId }); }
  lap("inventoryLevels");

  timings.totalMs = Date.now() - startedAt;
  console.log(`sync/all ${mode} timings (ms):`, JSON.stringify(timings));
  const last_synced_at = new Date().toISOString();
  await supabase.from("sync_status").upsert(
    { sync_type: "all", last_synced_at, tenant_id: tenantId },
    { onConflict: "sync_type,tenant_id" }
  );

  if (errors.length > 0) return { status: 207, body: { success: false, mode, results, errors, timings, last_synced_at } };
  // Only a clean run moves the "changes since" mark forward; after a failure the next sync repeats the same window
  await recordSuccess(tenantId, { mode, startedAt: new Date(startedAt), legacyFullAt });
  return { status: 200, body: { success: true, mode, results, timings, last_synced_at } };
  } finally {
    await releaseRun(tenantId);
  }
}
