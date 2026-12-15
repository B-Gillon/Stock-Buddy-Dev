// /src/lib/tenantLogo.js
// Each store's logo (Settings -> PDF) is kept in that store's own settings (key "pdf.logo", as a data URL), so one store's
// logo never shows up on another's POs or emails. Server-side only.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { supabase } from '@/lib/supabaseClient';

const KEY = 'pdf.logo';
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** The Stock Buddy logo, used on PDFs for a store that has not uploaded its own. */
async function defaultLogo() {
  try { return { buffer: await readFile(path.join(process.cwd(), 'public', 'logo.png')), contentType: 'image/png' }; }
  catch { return null; }
}

/**
 * The store's own logo. With { fallback: true } a store without one gets the Stock Buddy logo (PDFs and the Settings preview);
 * emails use only a logo the store uploaded.
 * @returns {Promise<{buffer:Buffer, contentType:string}|null>}
 */
export async function getTenantLogo(tenantId, { fallback = false } = {}) {
  const own = await ownLogo(tenantId);
  return own ?? (fallback ? defaultLogo() : null);
}

async function ownLogo(tenantId) {
  if (!tenantId) return null;
  const { data } = await supabase.from('settings').select('value').eq('tenant_id', tenantId).eq('key', KEY).maybeSingle();
  const m = /^data:(image\/(?:png|jpeg));base64,([\s\S]+)$/.exec(data?.value ?? '');
  return m ? { contentType: m[1], buffer: Buffer.from(m[2], 'base64') } : null;
}

/** Checks it really is a PNG or JPEG of a reasonable size, then saves it for the store. Throws a message fit to show. */
export async function saveTenantLogo(tenantId, buffer) {
  if (buffer.length > LOGO_MAX_BYTES) throw new Error('The logo must be 2 MB or smaller.');
  let format;
  try { format = (await sharp(buffer).metadata()).format; } catch { format = null; }
  if (format !== 'png' && format !== 'jpeg') throw new Error('Only PNG and JPG files are accepted.');
  const contentType = format === 'png' ? 'image/png' : 'image/jpeg';
  const { error } = await supabase.from('settings').upsert(
    { tenant_id: tenantId, key: KEY, value: `data:${contentType};base64,${buffer.toString('base64')}`, updated_at: new Date().toISOString() },
    { onConflict: 'tenant_id,key' }
  );
  if (error) throw error;
}

/** The logo sized for an email (at most 300 x 120), or null when the store has none. */
export async function getEmailLogo(tenantId) {
  const logo = await getTenantLogo(tenantId);
  if (!logo) return null;
  try {
    const buffer = await sharp(logo.buffer).resize({ width: 300, height: 120, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return { buffer, contentType: 'image/png' };
  } catch { return null; }
}
