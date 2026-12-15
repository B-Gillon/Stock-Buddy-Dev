// New POs: purchase orders sent to this supplier
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { requireSupplier, fmtDate } from '@/lib/supplierPortal';
import ClickRow from '@/app/supplier-portal/components/ClickRow';
import PortalFrame from '../components/PortalFrame';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New POs – Stock Buddy', robots: { index: false, follow: false } };

const LABEL = { partially_shipped: 'Partially shipped', shipped: 'Shipped', pending_acknowledgement: 'Needs acknowledgement', waiting_to_ship: 'Waiting to ship', partially_received: 'Partially received', received: 'Received', cancelled: 'Cancelled' };

export default async function OrdersPage() {
  const s = await requireSupplier();
  // New POs = sent to the supplier but not yet retrieved (downloaded or picked up by their system)
  const { data } = await supabase
    .from('purchase_orders')
    .select('id, po_number, status, po_date, expected_date, expected_ship_date, location:locations ( name )')
    .eq('tenant_id', s.tenantId).eq('supplier_id', s.supplierId)
    .in('status', ['pending_acknowledgement', 'waiting_to_ship', 'partially_shipped', 'shipped'])
    .is('supplier_retrieved_at', null)
    .order('po_date', { ascending: false }).limit(300);
  // Any shipping activity takes a PO off this list
  const ids = (data ?? []).map((p) => p.id);
  const { data: shp } = ids.length ? await supabase.from('shipments').select('po_id').eq('tenant_id', s.tenantId).in('po_id', ids) : { data: [] };
  const hasShipment = new Set((shp ?? []).map((x) => x.po_id));
  const rows = (data ?? []).filter((p) => !hasShipment.has(p.id));

  const Table = ({ items }) => (
    <table className="w-full text-sm">
      <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-400">
        <th className="py-1 font-medium">PO Number</th><th className="py-1 font-medium">Ship To</th>
        <th className="py-1 font-medium">PO Create Date</th><th className="py-1 font-medium">Requested Ship Date</th>
        <th className="py-1 font-medium">Expected Ship Date</th><th className="py-1 font-medium">Status</th>
      </tr></thead>
      <tbody>
        {items.map((p) => (
          <ClickRow key={p.id} href={`/supplier-portal/orders/${p.id}?from=orders`} className="border-b border-gray-50 last:border-0">
            <td className="py-1.5"><Link className="text-blue-700 hover:underline" href={`/supplier-portal/orders/${p.id}`}>{p.po_number}</Link></td>
            <td className="py-1.5 text-gray-700">{(Array.isArray(p.location) ? p.location[0] : p.location)?.name ?? '—'}</td>
            <td className="py-1.5 text-gray-700">{fmtDate(p.po_date)}</td>
            <td className="py-1.5 text-gray-700">{fmtDate(p.expected_date)}</td>
            <td className="py-1.5 text-gray-700">{fmtDate(p.expected_ship_date)}</td>
            <td className="py-1.5 text-gray-700">{LABEL[p.status] ?? p.status}</td>
          </ClickRow>
        ))}
      </tbody>
    </table>
  );

  return (
    <PortalFrame supplierName={s.supplierName} email={s.email}>
      <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">New POs ({rows.length})</h2>
        {rows.length === 0 ? <p className="text-sm text-gray-400">No new purchase orders.</p> : <Table items={rows} />}
      </section>
    </PortalFrame>
  );
}
