import { Suspense } from 'react';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';

export const metadata = { title: 'Set password' };

export default function ResetPasswordPage() {
  // useSearchParams needs a Suspense boundary so the rest of the page can be prerendered.
  return <Suspense fallback={<div className="auth-form"><p>Loading…</p></div>}><ResetPasswordForm /></Suspense>;
}
