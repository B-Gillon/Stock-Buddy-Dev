// /src/lib/sync/shopifyHelpers.js

import axios from "axios";

export const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2026-10";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_THROTTLE_RETRIES = 8;

export async function shopifyGraphQL(query, variables = {}, credentials = {}) {
  const domain      = credentials.shopDomain  ?? process.env.SHOPIFY_STORE_DOMAIN;
  const accessToken = credentials.accessToken ?? process.env.SHOPIFY_ADMIN_API_TOKEN;

  const url = `https://${domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;

  // Shopify answers "Throttled" (or HTTP 429) when a store's request budget runs out.
  // Wait and try again, a little longer each time, instead of failing the whole sync.
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await axios.post(
        url,
        { query, variables },
        {
          headers: {
            "X-Shopify-Access-Token": accessToken,
            "Content-Type": "application/json",
          },
        }
      );
    } catch (err) {
      if (err.response?.status === 429 && attempt < MAX_THROTTLE_RETRIES) {
        const retryAfter = Number(err.response.headers?.["retry-after"]);
        await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** attempt) * 1000);
        continue;
      }
      throw err;
    }

    const errors = response.data.errors;
    if (!errors) return response.data.data;

    const throttled = Array.isArray(errors) && errors.some((e) => e?.extensions?.code === "THROTTLED");
    if (throttled && attempt < MAX_THROTTLE_RETRIES) {
      await sleep(Math.min(2 ** attempt, 10) * 1000);
      continue;
    }

    console.error("GraphQL errors:", JSON.stringify(errors, null, 2));
    const detail = Array.isArray(errors) ? errors.map((e) => e?.message).filter(Boolean).join("; ") : "";
    throw new Error(detail ? `Shopify GraphQL error: ${detail}` : "Shopify GraphQL error");
  }
}

export async function shopifyRestGet(path, params = {}, credentials = {}) {
  const domain      = credentials.shopDomain  ?? process.env.SHOPIFY_STORE_DOMAIN;
  const accessToken = credentials.accessToken ?? process.env.SHOPIFY_ADMIN_API_TOKEN;

  const url = `https://${domain}/admin/api/${SHOPIFY_API_VERSION}/${path}.json`;

  const response = await axios.get(url, {
    headers: {
      "X-Shopify-Access-Token": accessToken,
      "Content-Type": "application/json",
    },
    params,
  });

  return response.data;
}

export function gidToId(gid) {
  if (!gid) return null;
  const parts = gid.split("/");
  return parts[parts.length - 1];
}
