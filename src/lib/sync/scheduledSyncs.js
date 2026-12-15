// /src/lib/sync/scheduledSyncs.js
// The "store_sync" background job: for every store, runs the full or incremental sync its own settings call for.
import { supabase } from "@/lib/supabaseClient";
import { logError } from "@/lib/logError";
import { readSyncSettings, lastFullDue } from "@/lib/sync/syncSettings";
import { lastFullSync, lastAnySync } from "@/lib/sync/syncState";
import { runStoreSync } from "@/lib/sync/runStoreSync";

const BUDGET_MS = 240 * 1000; // stop starting new stores near the end of the 300-second limit

/** What a store's schedule calls for right now: "full" | "incremental" | null. */
export async function dueSync(tenantId, now = Date.now()) {
  const s = await readSyncSettings(tenantId);
  const due = lastFullDue(s, now);
  if (due) {
    const lastFull = await lastFullSync(tenantId);
    if (!lastFull || lastFull.getTime() < due.getTime()) return "full";
  }
  if (s.incremental_minutes > 0) {
    const last = await lastAnySync(tenantId);
    if (!last || now - last.getTime() >= s.incremental_minutes * 60000) return "incremental";
  }
  return null;
}

export async function runScheduledSyncs() {
  const started = Date.now();
  const { data: tenants } = await supabase.from("tenants").select("id").is("uninstalled_at", null);
  const summary = { stores: tenants?.length ?? 0, full: 0, incremental: 0, failed: 0 };
  for (const t of tenants ?? []) {
    if (Date.now() - started > BUDGET_MS) break;
    try {
      const mode = await dueSync(t.id);
      if (!mode) continue;
      const { body } = await runStoreSync(t.id, mode);
      if (body.skipped) continue;
      if (body.success) summary[mode]++; else summary.failed++;
    } catch (err) {
      summary.failed++;
      await logError({ source: "scheduler/store_sync", error: err, tenantId: t.id });
    }
  }
  return summary;
}
