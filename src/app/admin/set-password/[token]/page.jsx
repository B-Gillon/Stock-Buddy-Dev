// src/app/admin/set-password/[token]/page.jsx — landing page for the admin set-up / reset email link
import AuthShell from '@/app/components/AuthShell';
import { peekAdminToken } from '@/lib/auth/adminTokens';
import { AdminSetPasswordForm } from '../../components/AdminAuthForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin password – Stock Buddy', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function AdminSetPasswordPage({ params }) {
  const { token } = await params;
  const row = await peekAdminToken(token);
  if (!row) {
    return (
      <AuthShell title="This link is no longer valid">
        <p className="text-sm text-gray-700">It may have expired or already been used.</p>
        <a href="/admin/forgot" className="mt-3 inline-block text-sm text-blue-600 hover:underline">Get a new link</a>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={row.purpose === 'set_password' ? 'Create your admin password' : 'Choose a new admin password'}>
      <AdminSetPasswordForm token={token} />
    </AuthShell>
  );
}
