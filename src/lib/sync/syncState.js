// /src/lib/sync/syncState.js
// Decides whether a sync is full or incremental, and keeps the bookkeeping (in sync_status):
//   sync_watermark  - when the last fully successful sync STARTED (the next incremental asks Shopify for changes since then)
//   full_sync       - when the last fully successful FULL sync finished
//   sync_running    - set while a sync is in progress, so two don't run at once
import { supabase } from "@/lib/supabaseClient";

export const OVERLAP_MS    = 5 * 60 * 1000;            // look back a little past the last start: nothing slips through
export const FULL_EVERY_MS = 7 * 24 * 60 * 60 * 1000;  // a full sync at least weekly
const STALE_RUN_MS         = 10 * 60 * 1000;           // a run older than this is treated as dead

async function read(tenantId, type) {
  const { data } = await supabase.from("sync_status").select("last_synced_at").eq("tenant_id", tenantId).eq("sync_type", type).maybeSingle();
  return data?.last_synced_at ? new Date(data.last_synced_at) : null;
}
const write = (tenantId, type, when) =>
  supabase.from("sync_status").upsert({ sync_type: type, last_synced_at: when.toISOString(), tenant_id: tenantId }, { onConflict: "sync_type,tenant_id" });

/** requested: "full" | "incremental" | "auto". Returns { mode, since, legacyFullAt } (since is an ISO time, or null for a full sync). */
export async function planSync(tenantId, requested = "auto") {
  if (requested === "full") return { mode: "full", since: null };
  let [mark, full] = await Promise.all([read(tenantId, "sync_watermark"), read(tenantId, "full_sync")]);
  // Stores synced before incremental syncing existed: every earlier sync was a full one, so the last
  // "all" sync time stands in for both marks and the first run only brings in what changed since then.
  let legacyFullAt = null;
  if (!mark) {
    const legacy = await read(tenantId, "all");
    if (legacy) { mark = legacy; if (!full) { full = legacy; legacyFullAt = legacy; } }
  }
  const due = !mark || !full || Date.now() - full.getTime() > FULL_EVERY_MS;
  if (requested === "auto" && due) return { mode: "full", since: null };
  if (!mark) return { mode: "full", since: null };
  return { mode: "incremental", since: new Date(mark.getTime() - OVERLAP_MS).toISOString(), legacyFullAt };
}

/** Claims the "running" flag. Returns false when another sync is already running. */
export async function claimRun(tenantId) {
  const running = await read(tenantId, "sync_running");
  if (running && Date.now() - running.getTime() < STALE_RUN_MS) return false;
  await write(tenantId, "sync_running", new Date());
  return true;
}
// Marks the run finished (a time long past reads as "not running"; nothing is removed)
export const releaseRun = (tenantId) => write(tenantId, "sync_running", new Date(0));

export async function recordSuccess(tenantId, { mode, startedAt, legacyFullAt = null }) {
  await write(tenantId, "sync_watermark", startedAt);
  if (mode === "full") await write(tenantId, "full_sync", new Date());
  else if (legacyFullAt) await write(tenantId, "full_sync", legacyFullAt);
}

/** Shopify search filter for "changed since" (null = no filter). */
export const updatedSince = (since) => (since ? `updated_at:>'${since}'` : null);

/** Runs `fn` over slices of a list (keeps .in() filters a sensible size). */
export async function inChunks(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...((await fn(list.slice(i, i + size))) ?? []));
  return out;
}
