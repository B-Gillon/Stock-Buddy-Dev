import { shopifyGraphQL } from "./shopifyHelpers";
import { updatedSince } from "./syncState";

// Shopify allows at most 250 items per page of any list, and 2048 variants per product.
const FIRST_PAGE_VARIANTS = 100;
const EXTRA_PAGE_VARIANTS = 250;

const VARIANT_FIELDS = `
  id
  title
  sku
  barcode
  price
  compareAtPrice
  taxable
  inventoryPolicy
  image { url }
  inventoryItem {
    id
    unitCost { amount }
    measurement {
      weight {
        unit
        value
      }
    }
  }
  selectedOptions { name value }
`;

const PRODUCTS_QUERY = `
  query FetchProducts($first: Int!, $after: String, $query: String) {
    products(first: $first, after: $after, query: $query) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id
          title
          handle
          status
          vendor
          productType
          bodyHtml
          tags
          featuredImage { url }
          options { name }
          productCategory {
            productTaxonomyNode {
              fullName
            }
          }
          collections(first: 50) {
            edges { node { id title } }
          }
          variants(first: ${FIRST_PAGE_VARIANTS}) {
            pageInfo { hasNextPage endCursor }
            edges {
              node {
                ${VARIANT_FIELDS}
              }
            }
          }
        }
      }
    }
  }
`;

const MORE_VARIANTS_QUERY = `
  query FetchMoreVariants($id: ID!, $first: Int!, $after: String) {
    product(id: $id) {
      variants(first: $first, after: $after) {
        pageInfo { hasNextPage endCursor }
        edges {
          node {
            ${VARIANT_FIELDS}
          }
        }
      }
    }
  }
`;

// Reads the rest of a product's variants (the first page came with the product list),
// stopping at maxVariants. Returns { edges, truncated } where truncated means Shopify
// has more variants than maxVariants.
async function fetchRemainingVariants(product, maxVariants, credentials) {
  const edges = [...(product.variants?.edges || [])];
  let hasNext = !!product.variants?.pageInfo?.hasNextPage;
  let after   = product.variants?.pageInfo?.endCursor ?? null;

  while (hasNext && edges.length < maxVariants) {
    const first = Math.min(EXTRA_PAGE_VARIANTS, maxVariants - edges.length);
    const data  = await shopifyGraphQL(MORE_VARIANTS_QUERY, { id: product.id, first, after }, credentials);
    const page  = data.product?.variants;
    if (!page) break;
    edges.push(...(page.edges || []));
    hasNext = page.pageInfo.hasNextPage;
    after   = page.pageInfo.endCursor;
  }

  return { edges: edges.slice(0, maxVariants), truncated: hasNext || edges.length > maxVariants };
}

// maxVariants: most variants to keep per product (the "Max variants per product" setting).
export default async function fetchProducts({ shopDomain, accessToken } = {}, { maxVariants = 2048, since = null } = {}) {
  const credentials = { shopDomain, accessToken };
  const all = [];
  let after = null;
  let hasNext = true;

  while (hasNext) {
    const data = await shopifyGraphQL(PRODUCTS_QUERY, { first: 100, after, query: updatedSince(since) }, credentials);
    const edges = data.products.edges || [];
    edges.forEach((e) => all.push(e.node));
    hasNext = data.products.pageInfo.hasNextPage;
    after = data.products.pageInfo.endCursor;
  }

  // Products with more variants than the first page: fetch the rest, up to maxVariants.
  let cappedProducts = 0;
  for (const product of all) {
    if (!product.variants?.pageInfo?.hasNextPage) continue;
    const { edges, truncated } = await fetchRemainingVariants(product, maxVariants, credentials);
    product.variants.edges = edges;
    if (truncated) cappedProducts += 1;
  }
  if (cappedProducts > 0) {
    console.warn(`fetchProducts: ${cappedProducts} product(s) have more than ${maxVariants} variants; extra variants were not loaded.`);
  }

  return all;
}
