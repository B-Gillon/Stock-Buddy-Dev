'use client';
// PO > Shipments: "Create Shipment" for the retailer. Reuses the supplier's Create Shipment screen.
import { ShipmentProvider, CreateShipmentButton, HideWhileCreating, ShowWhileCreating, LinesTable } from '@/app/supplier-portal/orders/[id]/ShipmentProvider';

export default function RetailerShipmentCreator({ canShip, poId, lines, currency, config, lineColumns, children }) {
  return (
    <ShipmentProvider>
      <div className="space-y-4">
        <HideWhileCreating>
          <div className="flex justify-end">
            <CreateShipmentButton enabled={canShip} hint="A purchase order must be Waiting to Ship, Partially Shipped or Partially Received. If it is Pending Acknowledgement, the supplier must acknowledge it first." />
          </div>
          {children}
        </HideWhileCreating>
        <ShowWhileCreating>
          <LinesTable retailer poId={poId} lines={lines} currency={currency} config={config} lineColumns={lineColumns} labels={{ enabled: false, printMode: 'end' }} exportLinks={null} />
        </ShowWhileCreating>
      </div>
    </ShipmentProvider>
  );
}
