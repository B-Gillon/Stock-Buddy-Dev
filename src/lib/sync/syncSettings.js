// Per-store sync settings (table sync_settings). A store with no row uses the defaults.
import { supabase } from "@/lib/supabaseClient";

export const MAX_VARIANTS_MIN = 100;
export const MAX_VARIANTS_MAX = 2048; // Shopify's own limit per product
export const MAX_VARIANTS_DEFAULT = 2048;

export async function getMaxVariantsPerProduct(tenantId) {
  const { data, error } = await supabase
    .from("sync_settings")
    .select("max_variants_per_product")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read sync settings: ${error.message}`);
  const n = Number(data?.max_variants_per_product);
  if (!Number.isInteger(n)) return MAX_VARIANTS_DEFAULT;
  return Math.min(MAX_VARIANTS_MAX, Math.max(MAX_VARIANTS_MIN, n));
}
