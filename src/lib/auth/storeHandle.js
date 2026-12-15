// /src/lib/auth/storeHandle.js
// A store's sign-in page is /login/<store handle>, where the handle is the part of its Shopify address before
// ".myshopify.com". The handle only chooses which store's accounts the email and password are checked against; the session
// that results is tied to the account's own store, so changing the handle afterwards cannot move anyone into another store.
const SUFFIX = '.myshopify.com';

/** "my-store" -> "my-store.myshopify.com", or null when it is not a valid handle. */
export function shopDomainFromHandle(handle) {
  const h = String(handle ?? '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,60}$/.test(h) ? `${h}${SUFFIX}` : null;
}
export const handleFromShopDomain = (domain) => String(domain ?? '').toLowerCase().replace(SUFFIX, '');
export const signInPath = (shopDomain) => `/login/${handleFromShopDomain(shopDomain)}`;
