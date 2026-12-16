// /src/shared/layoutConfig.js
// One switch for how wide the app's pages are.
//   true  -> pages use the full width of the window (only a small side gutter remains)
//   false -> the previous look: pages in a centered column, at most ~1150 px wide
// To go back to the previous look, change this to false (or revert the commit that added this file).
export const FULL_WIDTH_LAYOUT = true;

// Inside the Shopify admin, use Shopify's own navigation menu (left sidebar) and title bar instead of the app's own
// header menu (Built for Shopify design requirements). Set to false to go back to the app's own header everywhere.
export const SHOPIFY_NATIVE_CHROME = true;

/** Tailwind class for a page's width limit. */
export const PAGE_MAX_W = FULL_WIDTH_LAYOUT ? 'max-w-none' : 'max-w-6xl';
