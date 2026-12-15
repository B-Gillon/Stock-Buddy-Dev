// src/app/login/[store]/page.jsx — a store's own sign-in page, /login/<store handle>
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, readSessionValue } from '@/lib/auth/session';
import { supabase } from '@/lib/supabaseClient';
import { shopDomainFromHandle } from '@/lib/auth/storeHandle';
import AuthShell from '@/app/components/AuthShell';
import LoginForm from '../LoginForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in – Stock Buddy', robots: { index: false, follow: false } };

export default async function StoreLoginPage({ params }) {
  // Someone already signed in goes to their own store: the path never moves anyone to a different one
  const s = readSessionValue((await cookies()).get(SESSION_COOKIE)?.value);
  if (s) redirect(s.role === 'supplier' ? '/supplier-portal' : '/dashboard');

  const { store } = await params;
  const domain = shopDomainFromHandle(store);
  const { data: tenant } = domain ? await supabase.from('tenants').select('shop_name').eq('shop_domain', domain).maybeSingle() : { data: null };
  return (
    <AuthShell title="Sign in">
      {tenant?.shop_name && <p className="-mt-2 mb-4 text-sm text-gray-500">{tenant.shop_name}</p>}
      <LoginForm store={String(store).toLowerCase()} />
    </AuthShell>
  );
}
