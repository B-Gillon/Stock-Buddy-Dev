// src/app/admin/page.jsx — master admin home (Brandon only)
import { redirect } from 'next/navigation';
import { getAdminFromCookies } from '@/lib/auth/adminGuard';
import { AdminSignOutButton } from './components/AdminAuthForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin – Stock Buddy', robots: { index: false, follow: false } };

export default async function AdminHomePage() {
  const admin = await getAdminFromCookies();
  if (!admin) redirect('/admin/login');
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-6">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <header className="flex items-center justify-between gap-3 rounded-lg bg-gray-800 px-4 py-3 shadow">
          <p className="text-lg font-semibold text-white">Stock Buddy Admin</p>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-300">{admin.email}</span>
            <AdminSignOutButton />
          </div>
        </header>
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <h1 className="mb-3 text-lg font-semibold text-gray-900">Admin</h1>
          <ul className="space-y-2 text-sm">
            <li><a href="/admin/activity" className="text-blue-600 hover:underline">Activity and beta testers</a></li>
          </ul>
          <p className="mt-4 text-xs text-gray-500">Global settings and reporting will be added here.</p>
        </section>
      </div>
    </main>
  );
}
