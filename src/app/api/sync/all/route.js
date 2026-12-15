// /src/app/api/sync/all/route.js
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getTenantId } from "@/lib/tenants";
import { logError } from "@/lib/logError";
import { getShopifyCredentials } from "@/lib/shopify/accessToken";
import syncProducts        from "@/lib/sync/syncProducts";
import syncVendors         from "@/lib/sync/syncVendors";
import syncLocations       from "@/lib/sync/syncLocations";
import syncInventoryItems  from "@/lib/sync/syncInventoryItems";
import syncInventoryLevels from "@/lib/sync/syncInventoryLevels";
import { planSync, claimRun, releaseRun, recordSuccess } from "@/lib/sync/syncState";

// Large catalogs take minutes (the 1,000-product test needed well over 100 seconds).
export const maxDuration = 300;

// Body: { mode: "auto" | "incremental" | "full" }. "auto" (the default) syncs only what changed since the last
// sync, and does a full sync when there has never been one or the last one is over a week old.
export async function POST(request) {
  const tenantId = await getTenantId(request);
  const body = await request.json().catch(() => ({}));
  const requested = ["full", "incremental"].includes(body?.mode) ? body.mode : "auto";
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
    return NextResponse.json({ success: false, error: err.message }, { status: 401 });
  }

  // One sync at a time per store
  if (!(await claimRun(tenantId))) {
    return NextResponse.json({ success: true, skipped: true, message: "A sync is already running." });
  }
  try {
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

  if (errors.length > 0) return NextResponse.json({ success: false, mode, results, errors, timings, last_synced_at }, { status: 207 });
  // Only a clean run moves the "changes since" mark forward; after a failure the next sync repeats the same window
  await recordSuccess(tenantId, { mode, startedAt: new Date(startedAt), legacyFullAt });
  return NextResponse.json({ success: true, mode, results, timings, last_synced_at });
  } finally {
    await releaseRun(tenantId);
  }
}
