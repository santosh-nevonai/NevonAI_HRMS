'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { MIN_PASSWORD_LENGTH } from '@/constants/auth';
import { api, ApiError, firstIssue } from '@/lib/api-client';

/** Sets a password from a reset link or a first-time invite (?invite=1). */
export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const invite = params.get('invite') === '1';
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const password = String(f.get('password'));
    if (password !== String(f.get('confirm'))) { setError('The passwords don’t match.'); return; }
    setBusy(true); setError('');
    try {
      await api('/api/auth/password/reset', { body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <div className="auth-form">
    <h2>Link not valid</h2>
    <p>This page needs the link from your email. Request a new one from the sign-in page.</p>
    <Link className="button primary auth-submit" href="/login">Go to sign in</Link>
  </div>;

  if (done) return <div className="auth-form">
    <div className="empty" style={{ padding: '10px 0 18px', justifyItems: 'start', textAlign: 'left' }}><CheckCircle2 size={34} /></div>
    <h2>Password set</h2>
    <p>{invite ? 'Your account is ready.' : 'Your password has been changed and you’ve been signed out everywhere.'} Sign in with your new password.</p>
    <Link className="button primary auth-submit" href="/login">Sign in</Link>
  </div>;

  return <div className="auth-form">
    <h2>{invite ? 'Set up your account' : 'Choose a new password'}</h2>
    <p>Use at least {MIN_PASSWORD_LENGTH} characters with letters and numbers.</p>
    <form onSubmit={submit}>
      <label>New password<input name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} /></label>
      <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} /></label>
      {error && <p className="message error" role="alert">{error}</p>}
      <button className="button primary auth-submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>
  </div>;
}
