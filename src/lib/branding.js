// /src/lib/branding.js
// A store's look (Settings -> Account): three colors and a header logo. Nothing is set until the store sets it, so the
// standard Stock Buddy look is the default. Server-side only.
import { supabase } from '@/lib/supabaseClient';

export const THEME_KEYS = { accent: 'theme.accent', header_text: 'theme.header_text', header_bg: 'theme.header_bg' };
export const THEME_DEFAULTS = { accent: '#155dfc', header_text: '#e5e7eb', header_bg: '#1e2939' };

/** "#abc", "ABC" or "#aabbcc" -> "#aabbcc"; null when it is not a hex color. */
export function normalizeHex(input) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(input ?? '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `#${h.toLowerCase()}`;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (hex, other, t) => { const a = rgb(hex), b = rgb(other); return toHex(a.map((v, i) => v * (1 - t) + b[i] * t)); };

/** Colors and header logo for a store ({} / null where not set). */
export async function getBranding(tenantId) {
  const empty = { accent: null, headerText: null, headerBg: null, headerLogo: null };
  if (!tenantId) return empty;
  const { data } = await supabase.from('settings').select('key, value').eq('tenant_id', tenantId).in('key', [...Object.values(THEME_KEYS), 'header.logo']);
  const v = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  const logo = /^data:image\/(png|jpeg);base64,/.test(v['header.logo'] ?? '') ? v['header.logo'] : null;
  return {
    accent: normalizeHex(v[THEME_KEYS.accent]), headerText: normalizeHex(v[THEME_KEYS.header_text]), headerBg: normalizeHex(v[THEME_KEYS.header_bg]),
    headerLogo: logo,
  };
}

/**
 * CSS used inside the Shopify admin instead of a store's own colors: Shopify's background, font and button style
 * (Built for Shopify asks apps to match the admin's look).
 */
export const EMBEDDED_CSS = [
  "html,body{background:#f1f1f1!important;font-family:Inter,-apple-system,BlinkMacSystemFont,'San Francisco','Segoe UI',Roboto,'Helvetica Neue',sans-serif!important;}",
  "button.bg-blue-600,a.bg-blue-600,button.bg-indigo-600,a.bg-indigo-600{background-color:#303030!important;color:#fff!important;}",
  "button.bg-blue-600:hover:not(:disabled),a.bg-blue-600:hover,button.bg-indigo-600:hover:not(:disabled),a.bg-indigo-600:hover{background-color:#1a1a1a!important;}",
].join('\n');

/**
 * CSS that applies the colors. The accent color replaces the blue used for buttons, links and highlights everywhere
 * (Tailwind reads those blues from CSS variables), and the header's static words.
 */
export function brandingCss({ accent, headerText, headerBg }) {
  const css = [];
  if (accent) {
    css.push(`:root{--color-blue-50:${mix(accent, '#ffffff', 0.92)};--color-blue-100:${mix(accent, '#ffffff', 0.84)};--color-blue-500:${mix(accent, '#ffffff', 0.12)};--color-blue-600:${accent};--color-blue-700:${mix(accent, '#000000', 0.15)};}`);
    css.push(`.sb-accent-text{background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;-webkit-text-fill-color:${accent}!important;color:${accent}!important;}`);
  }
  if (headerBg) css.push(`.sb-header{background-color:${headerBg};}`);
  if (headerText) css.push(`.sb-nav{color:${headerText};}`);
  return css.join('\n');
}
