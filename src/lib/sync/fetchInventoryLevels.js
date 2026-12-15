import { shopifyGraphQL } from "@/lib/sync/shopifyHelpers";

const INVENTORY_LEVELS_QUERY = `
  query GetInventoryLevels($cursor: String) {
    inventoryItems(first: 50, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        inventoryLevels(first: 20) {
          nodes {
            updatedAt
            location {
              id
            }
            quantities(names: ["available", "incoming"]) {
              name
              quantity
            }
          }
        }
      }
    }
  }
`;

export default async function fetchInventoryLevels(credentials = {}) {
  const allLevels = [];
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const data = await shopifyGraphQL(INVENTORY_LEVELS_QUERY, { cursor }, credentials);
    const { nodes, pageInfo } = data.inventoryItems;

    for (const item of nodes) {
      for (const level of item.inventoryLevels.nodes) {
        const availableEntry = level.quantities.find((q) => q.name === "available");
        const incomingEntry  = level.quantities.find((q) => q.name === "incoming");

        allLevels.push({
          shopify_inventory_item_id: item.id,
          shopify_location_id:       level.location.id,
          available:                 availableEntry?.quantity ?? null,
          incoming:                  incomingEntry?.quantity  ?? null,
          updated_at_shopify:        level.updatedAt,
        });
      }
    }

    hasNextPage = pageInfo.hasNextPage;
    cursor = pageInfo.endCursor;
  }

  return allLevels;
}

const CHANGED_LEVELS_QUERY = `
  query GetChangedLevels($id: ID!, $cursor: String, $query: String) {
    location(id: $id) {
      inventoryLevels(first: 100, after: $cursor, query: $query) {
        pageInfo { hasNextPage endCursor }
        nodes {
          updatedAt
          item { id }
          quantities(names: ["available", "incoming"]) { name quantity }
        }
      }
    }
  }
`;

/**
 * Incremental: only the inventory levels changed since `since`, asked location by location.
 * @param locationGids Shopify location GIDs of this store
 */
export async function fetchChangedInventoryLevels(credentials = {}, locationGids, since) {
  const all = [];
  for (const locationGid of locationGids) {
    let cursor = null;
    let hasNext = true;
    while (hasNext) {
      const data = await shopifyGraphQL(CHANGED_LEVELS_QUERY, { id: locationGid, cursor, query: `updated_at:>'${since}'` }, credentials);
      const page = data.location?.inventoryLevels;
      if (!page) break;
      for (const level of page.nodes) {
        all.push({
          shopify_inventory_item_id: level.item.id,
          shopify_location_id:       locationGid,
          available:                 level.quantities.find((q) => q.name === "available")?.quantity ?? null,
          incoming:                  level.quantities.find((q) => q.name === "incoming")?.quantity  ?? null,
          updated_at_shopify:        level.updatedAt,
        });
      }
      hasNext = page.pageInfo.hasNextPage;
      cursor = page.pageInfo.endCursor;
    }
  }
  return all;
}
