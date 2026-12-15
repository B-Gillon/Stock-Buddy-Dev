// /src/app/api/settings/logo/route.js — this store's logos: GET the image, POST a new one. ?kind=pdf (default) | email | header
import { NextResponse } from 'next/server';
import { getTenantId } from '@/lib/tenants';
import { logError } from '@/lib/logError';
import { getTenantLogo, saveTenantLogo, clearTenantLogo, hasTenantLogo, LOGO_KINDS } from '@/lib/tenantLogo';

const kindOf = (request) => { const k = new URL(request.url).searchParams.get('kind') ?? 'pdf'; return k in LOGO_KINDS ? k : 'pdf'; };

const forbidden = (request) => request.headers.get('x-auth-role') === 'supplier';

export async function GET(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    const logo = await getTenantLogo(tenantId, { kind: kindOf(request), fallback: true });
    if (!logo) return NextResponse.json({ error: 'No logo' }, { status: 404 });
    const own = await hasTenantLogo(tenantId, kindOf(request));   // false when this is the Stock Buddy default
    return new NextResponse(logo.buffer, { status: 200, headers: { 'Content-Type': logo.contentType, 'Cache-Control': 'no-store', 'X-Logo-Own': own ? '1' : '0' } });
  } catch (err) {
    await logError({ source: 'api/settings/logo/GET', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (forbidden(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let tenantId = null;
  try {
    tenantId = await getTenantId(request);
    await clearTenantLogo(tenantId, kindOf(request));
    return NextResponse.json({ success: true });
  } catch (err) {
    await logError({ source: 'api/settings/logo/DELETE', error: err, tenantId });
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
    try { await saveTenantLogo(tenantId, Buffer.from(await file.arrayBuffer()), kindOf(request)); }
    catch (err) { return NextResponse.json({ error: err.message }, { status: 400 }); }
    return NextResponse.json({ success: true });
  } catch (err) {
    await logError({ source: 'api/settings/logo/POST', error: err, tenantId });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
