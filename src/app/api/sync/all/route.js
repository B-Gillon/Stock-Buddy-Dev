// /src/app/api/sync/all/route.js
import { NextResponse } from "next/server";
import { getTenantId } from "@/lib/tenants";
import { runStoreSync } from "@/lib/sync/runStoreSync";

// Large catalogs take minutes (the 1,000-product test needed well over 100 seconds).
export const maxDuration = 300;

// Body: { mode: "auto" | "incremental" | "full" }. "auto" (the default) syncs only what changed since the last
// sync, and does a full sync only when there has never been one.
export async function POST(request) {
  const tenantId = await getTenantId(request);
  const body = await request.json().catch(() => ({}));
  const requested = ["full", "incremental"].includes(body?.mode) ? body.mode : "auto";
  const { status, body: out } = await runStoreSync(tenantId, requested);
  return NextResponse.json(out, { status });
}
