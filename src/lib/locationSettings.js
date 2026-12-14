// Per-location putaway settings and notes (table location_settings). A location with no row uses the defaults.
import { supabase } from "@/lib/supabaseClient";
import { PUTAWAY_METHODS } from "@/lib/putawayMethods";

export { PUTAWAY_METHODS };
export const DEFAULT_LOCATION_SETTINGS = { putaway_method: "separate", mixed_locations_allowed: false, notes: "" };

export async function getLocationSettings(tenantId, locationId) {
  if (!locationId) return { ...DEFAULT_LOCATION_SETTINGS };
  const { data, error } = await supabase.from("location_settings")
    .select("putaway_method, mixed_locations_allowed, notes")
    .eq("tenant_id", tenantId).eq("location_id", locationId).maybeSingle();
  if (error) throw new Error(`Failed to read location settings: ${error.message}`);
  return {
    putaway_method: PUTAWAY_METHODS.some((m) => m.value === data?.putaway_method) ? data.putaway_method : DEFAULT_LOCATION_SETTINGS.putaway_method,
    mixed_locations_allowed: data?.mixed_locations_allowed ?? DEFAULT_LOCATION_SETTINGS.mixed_locations_allowed,
    notes: data?.notes ?? "",
  };
}
