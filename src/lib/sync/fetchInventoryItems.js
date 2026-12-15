import { shopifyGraphQL } from "@/lib/sync/shopifyHelpers";
import { updatedSince } from "@/lib/sync/syncState";

const INVENTORY_ITEMS_QUERY = `
  query GetInventoryItems($cursor: String, $query: String) {
    inventoryItems(first: 50, after: $cursor, query: $query) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        sku
        tracked
        unitCost {
          amount
          currencyCode
        }
        countryCodeOfOrigin
        harmonizedSystemCode
        variant {
          id
        }
      }
    }
  }
`;

export default async function fetchInventoryItems(credentials = {}, { since = null } = {}) {
  const allItems = [];
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const data = await shopifyGraphQL(INVENTORY_ITEMS_QUERY, { cursor, query: updatedSince(since) }, credentials);
    const { nodes, pageInfo } = data.inventoryItems;

    allItems.push(...nodes);
    hasNextPage = pageInfo.hasNextPage;
    cursor = pageInfo.endCursor;
  }

  return allItems;
}
