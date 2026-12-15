import { RECEIVABLE_STATUSES } from '@/lib/poStatus';
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { getTenantIdFromHeaders } from "@/lib/tenants";
import AppLayout from "@/shared/components/layout/AppLayout";
import { shippedByLine } from '@/lib/shipments';
import { getLocationSettings } from "@/lib/locationSettings";
import ClientReceivePOPage from "../components/ClientReceivePOPage";

export default async function ReceivePOPage({ params }) {
  const { slug } = await params;

  const headersList = await headers();
  const tenantId = await getTenantIdFromHeaders(headersList);

  // Fetch PO by po_number (slug)
  const { data: po, error: poError } = await supabase
    .from("purchase_orders")
    .select(`
      *,
      supplier:suppliers!supplier_id (
        id,
        supplier_name,
        supplier_number,
        currency
      ),
      location:locations!ship_to_location_id (
        id,
        name,
        shopify_location_id,
        address1, address2, city, province, country, zip
      )
    `)
    .eq('tenant_id', tenantId).eq("po_number", slug)
    .single();

  if (poError || !po) notFound();

  // Only released or partially_received POs can be received
  if (!RECEIVABLE_STATUSES.includes(po.status)) {
    redirect(`/purchase-orders/${slug}`);
  }

  // Fetch lines (no inventory_items join — resolve separately)
  const { data: lines, error: linesError } = await supabase
    .from("purchase_order_lines")
    .select(`
      *,
      variant:variants!variant_id (
        id,
        sku,
        title,
        display_title,
        image_src,
        option1,
        option2,
        option3
      )
    `)
    .eq('tenant_id', tenantId).eq("purchase_order_id", po.id)
    .order("line_no", { ascending: true });

  if (linesError) throw new Error(linesError.message);

  // Fetch inventory items separately by variant_id
  const variantIds = (lines ?? []).map((l) => l.variant_id).filter(Boolean);
  let inventoryMap = {};
  if (variantIds.length > 0) {
    const { data: invItems } = await supabase
      .from("inventory_items")
      .select("variant_id, shopify_inventory_item_id")
      .eq('tenant_id', tenantId).in("variant_id", variantIds);

    (invItems ?? []).forEach((item) => {
      inventoryMap[item.variant_id] = item.shopify_inventory_item_id;
    });
  }

  const shipped = await shippedByLine((lines ?? []).map((l) => l.id));

  // Flatten for client component
  const flatLines = (lines ?? []).map((l) => ({
    id: l.id,
    line_no: l.line_no,
    sku: l.sku,
    title: l.title,
    display_title: l.variant?.display_title ?? l.title,
    image_src: l.variant?.image_src ?? null,
    variant_id: l.variant_id,
    order_qty_units: l.order_qty_units,
    received_qty_units: l.received_qty_units ?? 0,
    remaining_qty: l.order_qty_units - (l.received_qty_units ?? 0),
    shipped_qty: shipped[l.id] ?? 0,
    receivable_qty: Math.max(0, Math.min(l.order_qty_units - (l.received_qty_units ?? 0), (shipped[l.id] ?? 0) - (l.received_qty_units ?? 0))),
    unit_cost: l.unit_cost,
    extended_cost: l.extended_cost,
    shopify_inventory_item_id: inventoryMap[l.variant_id] ?? null,
  }));

  const locSettings = await getLocationSettings(tenantId, po.ship_to_location_id);

  const flatPO = {
    id: po.id,
    po_number: po.po_number,
    status: po.status,
    po_date: po.po_date,
    expected_date: po.expected_date,
    expected_ship_date: po.expected_ship_date,
    released_at: po.released_at,
    currency_code: po.currency_code ?? po.supplier?.currency ?? "USD",
    supplier_name: po.supplier?.supplier_name ?? "",
    supplier_number: po.supplier?.supplier_number ?? "",
    location_name: po.location?.name ?? "",
    location_address1: po.location?.address1 ?? "",
    location_address2: po.location?.address2 ?? "",
    location_city: po.location?.city ?? "",
    location_province: po.location?.province ?? "",
    location_country: po.location?.country ?? "",
    location_zip: po.location?.zip ?? "",
  };

  return (
    <AppLayout title={flatPO.po_number} showActionBar={false}>
      <ClientReceivePOPage po={flatPO} lines={flatLines} slug={slug} putawayMethod={locSettings.putaway_method} pushesToShopify={locSettings.receiving_source === "stock_buddy"} />
    </AppLayout>
  );
}
