// /src/app/api/settings/logo/route.js — this store's logo (Settings -> PDF): GET the image, POST a new one
import { NextResponse } from 'next/server';
import { getTenantId } from '@/lib/tenants';
import { logError } from '@/lib/logError';
import { getTenantLogo, saveTenantLogo } from '@/lib/tenantLogo';

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';

export async function GET(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const logo = await getTenantLogo(tenantId, { fallback: true });
    if (!logo) return NextResponse.json({ error: 'No logo' }, { status: 404 });
    return new NextResponse(logo.buffer, { status: 200, headers: { 'Content-Type': logo.contentType, 'Cache-Control': 'no-store' } });
  } catch (err) {
    await logError({ source: 'api/settings/logo/GET', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const file = (await request.formData()).get('logo');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    try { await saveTenantLogo(tenantId, Buffer.from(await file.arrayBuffer())); }
    catch (err) { return NextResponse.json({ error: err.message }, { status: 400 }); }
    return NextResponse.json({ success: true });
  } catch (err) {
    await logError({ source: 'api/settings/logo/POST', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
