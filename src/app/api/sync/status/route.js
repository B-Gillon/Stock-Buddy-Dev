// GET /api/sync/status  → { last_synced_at, auto_on_open, open_gap_minutes } for the "Sync Everything" button in the header
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { getTenantId } from "@/lib/tenants";
import { readSyncSettings } from "@/lib/sync/syncSettings";

export async function GET(request) {
  try {
    const tenantId = await getTenantId(request);
    const { data } = await supabase
      .from("sync_status")
      .select("last_synced_at")
      .eq("tenant_id", tenantId)
      .eq("sync_type", "all")
      .maybeSingle();
    const s = await readSyncSettings(tenantId);
    return NextResponse.json({ last_synced_at: data?.last_synced_at ?? null, auto_on_open: s.auto_on_open, open_gap_minutes: s.open_gap_minutes });
  } catch {
    return NextResponse.json({ last_synced_at: null });
  }
}
