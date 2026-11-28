'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { CardHead } from '@/components/ui';
import { MIN_PASSWORD_LENGTH } from '@/constants/auth';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { useHrms } from '@/providers/hrms-provider';

export function ChangePasswordCard() {
  const { toast } = useHrms();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const f = new FormData(form);
    const newPassword = String(f.get('newPassword'));
    if (newPassword !== String(f.get('confirm'))) { setError('The new passwords don’t match.'); return; }
    setBusy(true); setError('');
    try {
      await api('/api/auth/password/change', { body: { currentPassword: String(f.get('currentPassword')), newPassword } });
      form.reset();
      toast('Password changed. Your other sessions were signed out.');
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <section className="card">
    <CardHead title="Change password" icon={KeyRound} subtitle={`At least ${MIN_PASSWORD_LENGTH} characters, with letters and numbers`} />
    <form className="card-body form-grid" onSubmit={submit}>
      <label className="full">Current password<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={200} /></label>
      <label>New password<input name="newPassword" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} /></label>
      <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} /></label>
      {error && <p className="message error full" role="alert">{error}</p>}
      <div className="form-actions full"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button></div>
    </form>
  </section>;
}
