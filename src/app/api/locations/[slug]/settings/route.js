// /src/app/api/locations/[slug]/settings/route.js
// PUT { putaway_method?, mixed_locations_allowed?, receiving_source?, notes? } — Stock Buddy-only settings for a location.
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { getTenantId } from "@/lib/tenants";
import { getLocationSettings, PUTAWAY_METHODS, RECEIVING_SOURCES } from "@/lib/locationSettings";

function toSlug(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-");
}

export async function PUT(request, { params }) {
  if (request.headers.get("x-auth-role") === "supplier") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const tenantId = await getTenantId(request);
    const { slug } = await params;
    const body = await request.json();
    const { data: locations } = await supabase.from("locations").select("id, name").eq("tenant_id", tenantId);
    const location = (locations ?? []).find((l) => toSlug(l.name) === slug);
    if (!location) return NextResponse.json({ error: "Location not found" }, { status: 404 });

    const next = await getLocationSettings(tenantId, location.id);
    if (body.putaway_method !== undefined) {
      if (!PUTAWAY_METHODS.some((m) => m.value === body.putaway_method)) return NextResponse.json({ error: "Invalid Put Away method." }, { status: 400 });
      next.putaway_method = body.putaway_method;
    }
    if (body.mixed_locations_allowed !== undefined) next.mixed_locations_allowed = body.mixed_locations_allowed === true;
    if (body.receiving_source !== undefined) {
      if (!RECEIVING_SOURCES.some((r) => r.value === body.receiving_source)) return NextResponse.json({ error: "Invalid Receiving Source." }, { status: 400 });
      next.receiving_source = body.receiving_source;
    }
    if (body.notes !== undefined) next.notes = String(body.notes ?? "").slice(0, 4000);

    const { error } = await supabase.from("location_settings").upsert(
      { tenant_id: tenantId, location_id: location.id, putaway_method: next.putaway_method, mixed_locations_allowed: next.mixed_locations_allowed, receiving_source: next.receiving_source, notes: next.notes || null, updated_at: new Date().toISOString() },
      { onConflict: "tenant_id,location_id" }
    );
    if (error) throw new Error(error.message);
    return NextResponse.json({ settings: next });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
