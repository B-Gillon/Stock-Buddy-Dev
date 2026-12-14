/**
 * POST /api/purchase-orders/[id]/shipments
 *
 * The retailer creates a shipment on a supplier's behalf (PO > Shipments > Create Shipment).
 * Same rules as the supplier's own Create Shipment screen (createShipment): the retailer's Shipment
 * Settings, remaining quantities, lot numbers, and the PO status. No SSCC labels are generated here.
 *
 * Body: { shipment, cartons, clientDate }
 */
import { NextResponse } from "next/server";
import { getTenantId } from "@/lib/tenants";
import { supabase } from "@/lib/supabaseClient";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { readUserCookie } from "@/lib/shopify/userCookie";
import { userLabel } from "@/lib/userLabel";
import { createShipment } from "@/lib/createShipment";

async function actorName(request) {
  const cookie = readUserCookie(request);
  if (cookie?.name) return cookie.name;
  const shopifyUserId = request.headers.get("x-shopify-user-id");
  const shopDomain = request.headers.get("x-shop-domain");
  if (shopifyUserId && shopDomain) {
    const { data: su } = await supabaseAdmin.from("shop_users").select("name").eq("shop_domain", shopDomain).eq("user_id", shopifyUserId).maybeSingle();
    if (su?.name) return su.name;
  }
  const webUserId = request.headers.get("x-auth-user");
  if (webUserId) {
    const { data: u } = await supabase.from("app_users").select("email, username").eq("id", webUserId).maybeSingle();
    if (u) return userLabel(u);
  }
  return "Retailer";
}

export async function POST(request, { params }) {
  try {
    if (request.headers.get("x-auth-role") === "supplier") {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    const tenantId = await getTenantId(request);
    const { id: poId } = await params;
    let body;
    try { body = await request.json(); } catch { body = {}; }

    const { data: po } = await supabase.from("purchase_orders").select("id, supplier_id").eq("id", poId).eq("tenant_id", tenantId).maybeSingle();
    if (!po) return NextResponse.json({ ok: false, error: "PO not found" }, { status: 404 });

    const result = await createShipment({
      tenantId, supplierId: po.supplier_id, userName: await actorName(request),
      poId: po.id, shipment: body.shipment, cartons: body.cartons, clientDate: body.clientDate,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, shipmentNumber: result.shipmentNumber, shipmentId: result.shipmentId });
  } catch (err) {
    console.error("[purchase-orders/shipments] failed:", err);
    return NextResponse.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
