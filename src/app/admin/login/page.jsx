// src/app/admin/login/page.jsx — master admin sign-in (Brandon only; not linked from any public page)
import { redirect } from 'next/navigation';
import AuthShell from '@/app/components/AuthShell';
import { getAdminFromCookies } from '@/lib/auth/adminGuard';
import { AdminLoginForm } from '../components/AdminAuthForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin sign in – Stock Buddy', robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  if (await getAdminFromCookies()) redirect('/admin');
  return (
    <AuthShell title="Admin sign in">
      <AdminLoginForm />
    </AuthShell>
  );
}
