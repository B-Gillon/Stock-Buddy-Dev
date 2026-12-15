// /src/app/products/supplier-variant-data/import/page.jsx

import { headers } from "next/headers";
import { supabase } from "@/lib/supabaseClient";
import { getTenantIdFromHeaders } from "@/lib/tenants";
import ClientImportPage from "./components/ClientImportPage";

export const dynamic = "force-dynamic";

export default async function ImportSupplierVariantInfoPage() {
  const tenantId = await getTenantIdFromHeaders(await headers());
  const [suppliersRes] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, supplier_name, supplier_number")
      .eq("tenant_id", tenantId)
      .order("supplier_name", { ascending: true }),
  ]);

  return (
    <ClientImportPage
      suppliers={suppliersRes.data ?? []}
    />
  );
}

