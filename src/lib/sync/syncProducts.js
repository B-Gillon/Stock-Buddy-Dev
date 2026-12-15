import fetchProducts from "./fetchProducts";
import processProducts from "./processProducts";
import processVariants from "./processVariants";
import { supabase, insertRows, updateSyncStatus } from "./supabaseHelpers";
import fetchAllRows from "./fetchAllRows";
import { getMaxVariantsPerProduct } from "./syncSettings";
import { inChunks } from "./syncState";

// since: ISO time = incremental (only products changed since then); null = everything.
// Returns { changed } (number of products read from Shopify).
export default async function syncProducts(credentials = {}, tenantId, { since = null } = {}) {
  if (!tenantId) throw new Error("syncProducts requires a tenantId");

  // 1. FETCH PRODUCTS FROM SHOPIFY
  const maxVariants = await getMaxVariantsPerProduct(tenantId);
  const gqlProducts = await fetchProducts(credentials, { maxVariants, since });
  if (since && gqlProducts.length === 0) { await updateSyncStatus("products", tenantId); return { changed: 0 }; }

  // 2. PROCESS + INSERT PRODUCTS (tenant_id stamped in processProducts)
  const products = processProducts(gqlProducts, tenantId);

  const flattenedProducts = products.map((p) => {
    const flatCategory = p.category ? p.category.split("/").pop().trim() : "";
    return { ...p, category: flatCategory };
  });

  await insertRows("products", flattenedProducts, tenantId);
  await updateSyncStatus("products", tenantId);

  // 3. FETCH REAL PRODUCT UUIDs — scoped to this tenant only
  // Read in pages: one request returns at most 1,000 rows, and any product missed here
  // would silently lose all of its variants.
  const productCols = "id, shopify_product_id, category, collection, vendor, status, tags";
  const productRows = since
    ? await inChunks(products.map((p) => p.shopify_product_id), 100, async (ids) => {
        const { data, error } = await supabase.from("products").select(productCols).eq("tenant_id", tenantId).in("shopify_product_id", ids);
        if (error) throw new Error(`Failed to fetch product UUIDs: ${error.message}`);
        return data;
      })
    : await fetchAllRows(() =>
        supabase.from("products").select(productCols).eq("tenant_id", tenantId).order("id")
      ).catch((e) => { throw new Error(`Failed to fetch product UUIDs: ${e.message}`); });

  // Build lookup maps
  const productIdMap = {};
  const productLookup = {};
  for (const row of productRows) {
    productIdMap[row.shopify_product_id] = row.id;
    productLookup[row.id] = {
      category:   row.category   || "",
      collection: row.collection || "",
      vendor:     row.vendor     || "",
      status:     row.status     || "",
      tags:       Array.isArray(row.tags) ? row.tags : [],
    };
  }

  // 4. PROCESS VARIANTS (tenant_id passed through)
  const rawVariants = processVariants(gqlProducts, productIdMap, tenantId);

  // 5. FLATTEN VARIANTS WITH LOOKUP FIELDS
  const flattenedVariants = rawVariants.map((variant) => {
    const parent = productLookup[variant.product_id] || {};
    return {
      ...variant,
      product_category:   parent.category   || "",
      product_collection: parent.collection || "",
      product_vendor:     parent.vendor     || "",
      product_status:     parent.status     || "",
      product_tags:       Array.isArray(parent.tags) ? parent.tags : [],
    };
  });

  // 6. INSERT VARIANTS — strip lookup fields not in the variants table schema
  const variantsToInsert = flattenedVariants.map(({
    product_category,
    product_collection,
    product_vendor,
    product_status,
    product_tags,
    ...rest
  }) => rest);

  await insertRows("variants", variantsToInsert, tenantId);
  await updateSyncStatus("variants", tenantId);
  return { changed: gqlProducts.length };
}
