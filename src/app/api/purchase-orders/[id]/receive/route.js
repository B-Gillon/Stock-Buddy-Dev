/**
 * POST /api/purchase-orders/[id]/receive
 *
 * Records receiving for one or more lines on a purchase order.
 *
 * Body: { lines: [{ lineId, qtyToReceive, locations?: [{ bin, qty }] }], cartonIds? }
 *
 * The ship-to location's Put Away method decides what else happens (Locations -> Putaway):
 *   separate         - nothing more; received units wait as Ready for Putaway (the Putaway screen adds them to Shopify)
 *   during_receiving - `locations` (bin + qty, adding up to qtyToReceive) are recorded as put away and Shopify available is increased now
 *   none             - no putaway step; Shopify available is increased now
 *
 * Returns: { success, results: [{ lineId, success, newPOStatus?, error? }] }
 */
import { NextResponse } from "next/server";
import { getTenantId } from "@/lib/tenants";
import { supabase } from "@/lib/supabaseClient";
import { receiveInStockBuddy } from "@/lib/sync/po/receivePO";
import { logPOActivity } from "@/lib/logPOActivity";
import { logError } from "@/lib/logError";
import { shippedByLine } from "@/lib/shipments";
import { getLocationSettings } from "@/lib/locationSettings";
import { mixedLocationsError } from "@/lib/sync/po/mixedLocations";
import { pushAvailableToShopify, reversePushes } from "@/lib/sync/po/shopifyAvailable";
import { fetchPOWithLines } from "@/lib/sync/po/poSyncHelpers";

const BIN_RE = /^\d{1,20}$/;

export async function POST(request, { params }) {
  try {
    const tenantId = await getTenantId(request);
    const { id: poId } = await params;
    const body = await request.json();
    const { lines } = body;
    const cartonIds = Array.isArray(body.cartonIds) ? body.cartonIds : [];

    if (!Array.isArray(lines) || lines.length === 0) {
      return NextResponse.json(
        { success: false, error: "lines array is required" },
        { status: 400 }
      );
    }

    // Nothing can be received until the supplier has shipped it: per line, received can't pass shipped
    const { data: poLines } = await supabase.from("purchase_order_lines")
      .select("id, sku, title, received_qty_units").eq('tenant_id', tenantId).eq("purchase_order_id", poId);
    const lineById = new Map((poLines ?? []).map((l) => [l.id, l]));
    const shipped = await shippedByLine([...lineById.keys()]);
    for (const { lineId, qtyToReceive } of lines) {
      const l = lineById.get(lineId);
      if (!l) return NextResponse.json({ success: false, error: "A line does not belong to this purchase order." }, { status: 400 });
      const canReceive = Math.max(0, (shipped[lineId] ?? 0) - (l.received_qty_units ?? 0));
      if ((Number(qtyToReceive) || 0) > canReceive) {
        return NextResponse.json({
          success: false,
          error: `${l.sku || l.title}: only ${canReceive} unit${canReceive === 1 ? "" : "s"} can be received. Items must be shipped by the supplier before they can be received (shipped ${shipped[lineId] ?? 0}, already received ${l.received_qty_units ?? 0}).`,
        }, { status: 409 });
      }
    }

    // Scanned cartons must belong to this PO and not already be received
    if (cartonIds.length) {
      const { data: found } = await supabase.from('shipment_cartons')
        .select('id, received_at, shipment:shipments!shipment_id ( po_id )')
        .eq('tenant_id', tenantId).in('id', cartonIds);
      const okCarton = (c) => (Array.isArray(c.shipment) ? c.shipment[0] : c.shipment)?.po_id === poId && !c.received_at;
      if ((found ?? []).length !== cartonIds.length || !(found ?? []).every(okCarton)) {
        return NextResponse.json({ success: false, error: "A scanned carton was already received or isn't on this PO. Rescan and try again." }, { status: 409 });
      }
    }

    // ── Put Away method of the ship-to location ──────────────────────────────
    const { po: poRow, lines: fullLines } = await fetchPOWithLines(poId, tenantId);
    const locSettings = await getLocationSettings(tenantId, poRow.ship_to_location_id);
    const method = locSettings.putaway_method;
    const withPutaway = method === "during_receiving" || method === "none";
    const putRows = [];                // during_receiving: bins to record
    const qtyByLine = {};
    for (const { lineId, qtyToReceive } of lines) qtyByLine[lineId] = Number(qtyToReceive) || 0;
    if (method === "during_receiving") {
      for (const { lineId, qtyToReceive, locations } of lines) {
        const l = lineById.get(lineId);
        const qty = Number(qtyToReceive) || 0;
        if (qty <= 0) continue;
        const locs = Array.isArray(locations) ? locations : [];
        let total = 0;
        for (const loc of locs) {
          const bin = String(loc.bin ?? "").trim();
          const q = Number(loc.qty);
          if (!BIN_RE.test(bin)) return NextResponse.json({ success: false, error: `${l.sku || l.title}: Bin Location must be a number.` }, { status: 400 });
          if (!Number.isInteger(q) || q <= 0) return NextResponse.json({ success: false, error: `${l.sku || l.title}: Putaway must be a whole number above 0.` }, { status: 400 });
          putRows.push({ tenant_id: tenantId, po_id: poId, po_line_id: lineId, bin_location: bin, qty: q });
          total += q;
        }
        if (total !== qty) return NextResponse.json({ success: false, error: `${l.sku || l.title}: the Putaway quantities (${total}) must add up to the quantity received (${qty}).` }, { status: 400 });
      }
      if (!locSettings.mixed_locations_allowed && putRows.length) {
        const skuByLine = new Map((poLines ?? []).map((l) => [l.id, l.sku || l.title]));
        const mixedErr = await mixedLocationsError({ tenantId, locationId: poRow.ship_to_location_id, rows: putRows, skuByLine });
        if (mixedErr) return NextResponse.json({ success: false, error: mixedErr }, { status: 409 });
      }
    }

    // Shopify FIRST: if it can't be updated, nothing is received.
    let pushed = [];
    let creds = null, locId = null;
    if (withPutaway && locSettings.receiving_source === "stock_buddy") {
      const { data: pl } = await supabase.from("purchase_order_lines").select("id, putaway_qty_units, shopify_available_pushed").eq("purchase_order_id", poId).eq("tenant_id", tenantId);
      const plById = new Map((pl ?? []).map((x) => [x.id, x]));
      const plan = [];
      for (const [lineId, qty] of Object.entries(qtyByLine)) {
        if (qty <= 0) continue;
        const l = lineById.get(lineId);
        const cur = plById.get(lineId);
        const delta = Math.max(0, (cur?.putaway_qty_units ?? 0) + qty - (cur?.shopify_available_pushed ?? 0));
        if (delta === 0) continue;
        const itemId = fullLines.find((x) => x.id === lineId)?.variants?.inventory_items?.[0]?.shopify_inventory_item_id;
        if (!itemId) return NextResponse.json({ success: false, error: `${l.sku || l.title}: no Shopify inventory item. Nothing was received.` }, { status: 409 });
        plan.push({ lineId, label: l.sku || l.title, itemId, delta });
      }
      const pushRes = await pushAvailableToShopify({ tenantId, po: poRow, plan });
      if (!pushRes.ok) return NextResponse.json({ success: false, error: pushRes.error }, { status: pushRes.status });
      ({ pushed, creds, locId } = pushRes);
    }

    const results = [];

    for (const { lineId, qtyToReceive } of lines) {
      try {
        const result = await receiveInStockBuddy({ poId, lineId, qtyToReceive, tenantId });
        results.push({ lineId, success: true, ...result });
      } catch (lineErr) {
        await logError({
          source: "receivePO/line",
          error: lineErr,
          tenantId,
          context: { poId, lineId, qtyToReceive },
        });
        results.push({ lineId, success: false, error: lineErr.message });
      }
    }

    // A line that could not be received must not keep its Shopify increase
    const failedLines = new Set(results.filter((r) => !r.success).map((r) => r.lineId));
    const undo = pushed.filter((p) => failedLines.has(p.lineId));
    if (undo.length) { await reversePushes(creds, locId, undo, { tenantId, poId }); pushed = pushed.filter((p) => !failedLines.has(p.lineId)); }

    const allFailed = results.every((r) => !r.success);
    if (allFailed) {
      return NextResponse.json({ success: false, results }, { status: 500 });
    }

    // Record the putaway for what was received (bins only when entered; none = no bin rows)
    if (withPutaway) {
      try {
        const okLines = results.filter((r) => r.success).map((r) => r.lineId);
        const { data: pl } = await supabase.from("purchase_order_lines").select("id, putaway_qty_units, shopify_available_pushed").eq("purchase_order_id", poId).eq("tenant_id", tenantId).in("id", okLines);
        const rowsToSave = putRows.filter((r) => okLines.includes(r.po_line_id));
        if (rowsToSave.length) {
          const { error: insErr } = await supabase.from("po_line_putaways").insert(rowsToSave);
          if (insErr) throw new Error(insErr.message);
        }
        for (const cur of pl ?? []) {
          const p = pushed.find((x) => x.lineId === cur.id);
          const upd = { putaway_qty_units: (cur.putaway_qty_units ?? 0) + qtyByLine[cur.id] };
          if (p) upd.shopify_available_pushed = (cur.shopify_available_pushed ?? 0) + p.delta;
          const { error } = await supabase.from("purchase_order_lines").update(upd).eq("id", cur.id).eq("tenant_id", tenantId);
          if (error) throw new Error(error.message);
        }
        if (pushed.length) await supabase.from("purchase_orders").update({ shopify_synced_at: new Date().toISOString(), shopify_sync_error: null }).eq("id", poId).eq("tenant_id", tenantId);
        for (const r of rowsToSave) {
          await logPOActivity({ poId, tenantId, action: "putaway", request, comments: `${r.qty} unit${r.qty === 1 ? "" : "s"} put away in Bin Location ${r.bin_location}` });
        }
      } catch (e) {
        await reversePushes(creds, locId, pushed, { tenantId, poId });
        await logError({ source: "receivePO/putaway", error: e, tenantId, context: { poId } });
        return NextResponse.json({ success: false, error: `Received, but the putaway could not be recorded and Shopify was not updated: ${e.message}` }, { status: 500 });
      }
    }

    if (cartonIds.length && results.every((r) => r.success)) {
      await supabase.from('shipment_cartons').update({ received_at: new Date().toISOString() }).eq('tenant_id', tenantId).in('id', cartonIds);
    }

    await logPOActivity({ poId, tenantId, action: "received", request, comments: [cartonIds.length ? `${cartonIds.length} carton${cartonIds.length === 1 ? "" : "s"} received by scan` : null, method === "none" && pushed.length ? "Shopify available updated (no putaway)" : null].filter(Boolean).join("; ") || undefined });

    return NextResponse.json({ success: true, results });
  } catch (err) {
    const tenantId = null;
    await logError({ source: "receivePO", error: err, tenantId });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// cache-bust
