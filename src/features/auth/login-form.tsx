'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { useHrms } from '@/providers/hrms-provider';


export function LoginForm() {
  const { signIn } = useHrms();
  const [reset, setReset] = useState(false);
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  function switchMode(next: boolean) { setReset(next); setMessage(''); setError(false); setPassword(''); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      if (reset) {
        const result = await api<{ message: string }>('/api/auth/password/forgot', { body: { email } });
        setError(false); setMessage(result.message);
      } else {
        await api('/api/auth/login', { body: { email, password } });
        await signIn();
      }
    } catch (err) {
      setError(true);
      setMessage(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <div className="auth-form">
    {reset && <button className="text-button back" onClick={() => switchMode(false)}><ArrowLeft size={16} /> Back to sign in</button>}
    <h2>{reset ? 'Reset your password' : 'Sign in'}</h2>
    <p>{reset ? 'Enter your work email and we’ll send you a link to set a new password.' : 'Use your work email to access the employee portal.'}</p>
    <form onSubmit={submit}>
      <label>Work email<input type="email" name="email" autoComplete="username" placeholder="name@company.com" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      {!reset && <>
        <label>Password<span className="password">
          <input name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} required />
          <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
        </span></label>
        <button type="button" className="text-button forgot" onClick={() => switchMode(true)}>Forgot password?</button>
      </>}
      {message && <p className={error ? 'message error' : 'message success'} role={error ? 'alert' : 'status'}>{message}</p>}
      <button className="button primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : reset ? 'Send reset link' : 'Sign in'}</button>
    </form>
    {!reset && <>
      <p className="auth-alt">New to NevonAI HRMS? <Link className="text-button" href="/register">Request access</Link></p>
    </>}
  </div>;
}
