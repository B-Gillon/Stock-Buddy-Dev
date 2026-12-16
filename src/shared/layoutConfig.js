// /src/shared/layoutConfig.js
// One switch for how wide the app's pages are.
//   true  -> pages use the full width of the window (only a small side gutter remains)
//   false -> the previous look: pages in a centered column, at most ~1150 px wide
// To go back to the previous look, change this to false (or revert the commit that added this file).
export const FULL_WIDTH_LAYOUT = true;

/** Tailwind class for a page's width limit. */
export const PAGE_MAX_W = FULL_WIDTH_LAYOUT ? 'max-w-none' : 'max-w-6xl';
