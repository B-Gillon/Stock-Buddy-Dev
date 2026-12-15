// /src/lib/tenantLogo.js
// A store's logos are kept in that store's own settings, so one store's logo never shows up for another:
//   pdf    -> "pdf.logo"     (Settings -> PDF; also the fallback for emails)
//   email  -> "email.logo"   (Settings -> Account)
//   header -> "header.logo"  (Settings -> Account; replaces the SB logo in the page header)
// Stored as data URLs. Server-side only.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { supabase } from '@/lib/supabaseClient';

export const LOGO_KINDS = { pdf: 'pdf.logo', email: 'email.logo', header: 'header.logo' };
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const keyFor = (kind) => LOGO_KINDS[kind] ?? LOGO_KINDS.pdf;

/** The Stock Buddy logo, used on PDFs for a store that has not uploaded its own. */
async function defaultLogo() {
  try { return { buffer: await readFile(path.join(process.cwd(), 'public', 'logo.png')), contentType: 'image/png' }; }
  catch { return null; }
}

async function ownLogo(tenantId, kind) {
  if (!tenantId) return null;
  const { data } = await supabase.from('settings').select('value').eq('tenant_id', tenantId).eq('key', keyFor(kind)).maybeSingle();
  const m = /^data:(image\/(?:png|jpeg));base64,([\s\S]+)$/.exec(data?.value ?? '');
  return m ? { contentType: m[1], buffer: Buffer.from(m[2], 'base64') } : null;
}

/**
 * The store's own logo of this kind. With { fallback: true } the PDF logo falls back to the Stock Buddy logo for a store
 * that has not uploaded one (PDFs and the Settings preview).
 * @returns {Promise<{buffer:Buffer, contentType:string}|null>}
 */
export async function getTenantLogo(tenantId, { kind = 'pdf', fallback = false } = {}) {
  return (await ownLogo(tenantId, kind)) ?? (fallback && kind === 'pdf' ? defaultLogo() : null);
}

/** Checks it really is a PNG or JPEG of a reasonable size, then saves it for the store. Throws a message fit to show. */
export async function saveTenantLogo(tenantId, buffer, kind = 'pdf') {
  if (buffer.length > LOGO_MAX_BYTES) throw new Error('The logo must be 2 MB or smaller.');
  let format;
  try { format = (await sharp(buffer).metadata()).format; } catch { format = null; }
  if (format !== 'png' && format !== 'jpeg') throw new Error('Only PNG and JPG files are accepted.');
  let contentType = format === 'png' ? 'image/png' : 'image/jpeg';
  let toSave = buffer;
  if (kind === 'header') {   // the header has room for a logo about 3 times as wide as it is tall
    const m = await sharp(buffer).metadata();
    if (m.width && m.height && m.width / m.height > 3) throw new Error('This logo is too wide for the header. Use one that is no more than 3 times as wide as it is tall (for example 300 × 100 px).');
  }
  if (kind === 'header') {   // shown about 64 px tall: keep a small copy (it is sent with every page)
    toSave = await sharp(buffer).resize({ width: 480, height: 192, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    contentType = 'image/png';
  }
  const { error } = await supabase.from('settings').upsert(
    { tenant_id: tenantId, key: keyFor(kind), value: `data:${contentType};base64,${toSave.toString('base64')}`, updated_at: new Date().toISOString() },
    { onConflict: 'tenant_id,key' }
  );
  if (error) throw error;
}

/** Removes the store's own logo of this kind (the value is blanked, not deleted), so the default applies again. */
export async function clearTenantLogo(tenantId, kind) {
  const { error } = await supabase.from('settings').upsert(
    { tenant_id: tenantId, key: keyFor(kind), value: '', updated_at: new Date().toISOString() },
    { onConflict: 'tenant_id,key' }
  );
  if (error) throw error;
}

/** The logo for emails, sized (at most 300 x 120): the store's email logo, else its PDF logo, else none. */
export async function getEmailLogo(tenantId) {
  const logo = (await ownLogo(tenantId, 'email')) ?? (await ownLogo(tenantId, 'pdf'));
  if (!logo) return null;
  try {
    const buffer = await sharp(logo.buffer).resize({ width: 300, height: 120, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return { buffer, contentType: 'image/png' };
  } catch { return null; }
}

/** Whether the store has uploaded a logo of this kind. */
export async function hasTenantLogo(tenantId, kind) { return !!(await ownLogo(tenantId, kind)); }
