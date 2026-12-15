// /src/app/api/sync/settings/route.js
// Settings -> Scheduler -> Sync: this store's sync settings (GET) and changes to them (POST).
import { NextResponse } from "next/server";
import { getTenantId } from "@/lib/tenants";
import { logError } from "@/lib/logError";
import { readSyncSettings, saveSyncSettings, lastFullDue, nextFullDue } from "@/lib/sync/syncSettings";
import { lastAnySync, lastFullSync } from "@/lib/sync/syncState";

async function view(tenantId) {
  const settings = await readSyncSettings(tenantId);
  const [last, lastFull] = await Promise.all([lastAnySync(tenantId), lastFullSync(tenantId)]);
  const nextFull = nextFullDue(settings);
  const nextInc = settings.incremental_minutes > 0 ? new Date(Math.max(Date.now(), (last?.getTime() ?? 0) + settings.incremental_minutes * 60000)) : null;
  return {
    settings,
    last_synced_at: last?.toISOString() ?? null,
    last_full_at: lastFull?.toISOString() ?? null,
    next_full_at: nextFull?.toISOString() ?? null,
    next_incremental_at: nextInc?.toISOString() ?? null,
    missed_full: !!(settings.full !== "off" && lastFullDue(settings) && (!lastFull || lastFull < lastFullDue(settings))),
  };
}

const supplier = (request) => request.headers.get("x-auth-role") === "supplier";

export async function GET(request) {
  if (supplier(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let tenantId = null;
  try { tenantId = await getTenantId(request); return NextResponse.json(await view(tenantId)); }
  catch (err) { await logError({ source: "api/sync/settings/GET", error: err, tenantId }); return NextResponse.json({ error: err.message }, { status: 500 }); }
}

export async function POST(request) {
  if (supplier(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const body = await request.json().catch(() => ({}));
    await saveSyncSettings(tenantId, body);
    return NextResponse.json({ success: true, ...(await view(tenantId)) });
  } catch (err) {
    await logError({ source: "api/sync/settings/POST", error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
