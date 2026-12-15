// /src/lib/poDelivery.js
// Does this supplier have a way to be sent a PO? (email recipients or working SFTP delivery.) Server-side only.
import { supabase } from '@/lib/supabaseClient';
import { getTransmissionSettings, isSftpReady } from '@/lib/transmissionSettings';

export const NO_DELIVERY_MESSAGE =
  "This supplier isn't set up to receive purchase orders. Add email recipients or SFTP delivery on the supplier's Print/Export tab, then release the PO. You can keep it as a draft until then.";

export async function supplierCanReceivePO(tenantId, supplierId) {
  const { data: recipients } = await supabase
    .from('supplier_transmission_recipients')
    .select('to_emails')
    .eq('tenant_id', tenantId).eq('supplier_id', supplierId);
  if ((recipients ?? []).some((r) => String(r.to_emails ?? '').split(',').some((e) => e.trim()))) return true;
  const transmission = await getTransmissionSettings(supplierId, { withSecrets: true });
  return isSftpReady(transmission);
}
