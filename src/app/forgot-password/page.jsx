import AuthShell from '@/app/components/AuthShell';
import ForgotForm from './ForgotForm';

export const metadata = { title: 'Reset password – Stock Buddy', robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ searchParams }) {
  const store = String((await searchParams)?.store ?? '').slice(0, 61);
  return (
    <AuthShell title="Reset your password">
      <ForgotForm store={store} />
    </AuthShell>
  );
}
