// Settings -> Scheduler: run a job now.
import { NextResponse } from 'next/server';
import { runJob } from '@/lib/scheduledJobs';
import { getTenantId } from '@/lib/tenants';
import { isPlatformAdmin } from '@/lib/platformAdmin';

export const maxDuration = 300;

export async function POST(request) {
  if (request.headers.get('x-auth-role') === 'supplier') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let allowed = false;
  try { allowed = await isPlatformAdmin(await getTenantId(request)); } catch { /* not allowed */ }
  if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { key } = await request.json().catch(() => ({}));
  const result = await runJob(String(key ?? ''), 'manual');
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
