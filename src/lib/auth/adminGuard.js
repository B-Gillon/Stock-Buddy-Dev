// /src/lib/auth/adminGuard.js
// Who is the signed-in master admin? Checks the signed cookie AND that the account is still active in the database,
// so disabling an admin takes effect immediately.
import { cookies } from 'next/headers';
import { supabase } from '@/lib/supabaseClient';
import { ADMIN_COOKIE, readAdminSessionValue } from '@/lib/auth/adminSession';

async function activeAdmin(session) {
  if (!session) return null;
  const { data } = await supabase.from('platform_admins').select('id, email, status').eq('id', session.aid).maybeSingle();
  return data && data.status === 'active' ? { id: data.id, email: data.email } : null;
}

/** For server components and pages. Returns { id, email } or null. */
export async function getAdminFromCookies() {
  return activeAdmin(readAdminSessionValue((await cookies()).get(ADMIN_COOKIE)?.value));
}

/** For API routes. Returns { id, email } or null. */
export async function getAdminFromRequest(request) {
  return activeAdmin(readAdminSessionValue(request.cookies.get(ADMIN_COOKIE)?.value));
}

/** For the admin API routes: true for the signed-in master admin, or (as before) a request carrying the secret key. */
export async function adminAuthorized(request) {
  const key = request.nextUrl?.searchParams.get('key') ?? new URL(request.url).searchParams.get('key');
  if (process.env.ADMIN_SECRET_KEY && key === process.env.ADMIN_SECRET_KEY) return true;
  return !!(await getAdminFromRequest(request));
}
