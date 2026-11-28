'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { departments } from '@/constants/hrms-data';
import { api, ApiError, firstIssue } from '@/lib/api-client';

/** HRMS accounts are provisioned by HR, so registration is an access request that HR approves. */
export function RegisterForm() {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const fullName = String(f.get('name')).trim();
    const email = String(f.get('email')).trim().toLowerCase();
    if (!email.endsWith('@nevonai.com')) { setError('Use your NevonAI work email address.'); return; }
    setBusy(true); setError('');
    try {
      await api('/api/auth/access-requests', { body: { fullName, email, employeeCode: String(f.get('code') || '') || undefined, department: String(f.get('dept') || '') || undefined } });
      setSent(fullName.split(' ')[0] || 'there');
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <div className="auth-form">
    <div className="empty" style={{ padding: '10px 0 18px', justifyItems: 'start', textAlign: 'left' }}><CheckCircle2 size={34} /></div>
    <h2>Request sent</h2>
    <p>Thanks, {sent}. People Operations will verify your details and email you a link to set your password, usually within one working day.</p>
    <Link className="button primary auth-submit" href="/login">Back to sign in</Link>
  </div>;

  return <div className="auth-form">
    <Link className="text-button back" href="/login"><ArrowLeft size={16} /> Back to sign in</Link>
    <h2>Request access</h2>
    <p>Accounts are created by HR. Tell us who you are and we’ll set yours up.</p>
    <form onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={120} placeholder="e.g. Rhea Kapoor" /></label>
      <label>Work email<input name="email" type="email" autoComplete="email" required placeholder="name@nevonai.com" /></label>
      <label>Employee ID (if you have one)<input name="code" maxLength={20} placeholder="NV-000" /></label>
      <label>Department<select name="dept" defaultValue="">{[<option key="" value="">Select your department</option>, ...departments.map(d => <option key={d.code}>{d.name}</option>)]}</select></label>
      {error && <p className="message error" role="alert">{error}</p>}
      <button className="button primary auth-submit" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
    </form>
  </div>;
}
