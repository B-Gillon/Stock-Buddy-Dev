// src/app/admin/forgot/page.jsx — first-time password setup and reset for the master admin
import AuthShell from '@/app/components/AuthShell';
import { AdminForgotForm } from '../components/AdminAuthForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin password – Stock Buddy', robots: { index: false, follow: false } };

export default function AdminForgotPage() {
  return (
    <AuthShell title="Set up or reset admin password">
      <AdminForgotForm />
    </AuthShell>
  );
}
