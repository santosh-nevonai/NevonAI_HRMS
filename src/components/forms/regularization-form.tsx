'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';

type Result = { usedThisMonth: number; monthlyLimit: number; atLimit: boolean; overLimit: boolean };

export function RegularizationForm({ onDone }: { onDone: (submitted: boolean) => void }) {
  const { toast } = useHrms();
  const today = todayIST();
  const [kind, setKind] = useState('MISSED_PUNCH');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const requestedIn = String(f.get('in') || '') || undefined;
    const requestedOut = String(f.get('out') || '') || undefined;
    setBusy(true); setError('');
    try {
      const result = await api<Result>('/api/me/regularizations', { body: { date: String(f.get('date')), kind, requestedIn, requestedOut, reason: String(f.get('reason')).trim() } });
      toast(result.overLimit ? `Request sent. You’re over the monthly limit (${result.usedThisMonth} of ${result.monthlyLimit}); HR will see this.`
        : result.atLimit ? `Request sent. You’ve reached the monthly limit of ${result.monthlyLimit}.` : 'Regularization request sent to your manager.');
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="leave-form" onSubmit={submit}>
    <label>Date<input type="date" name="date" defaultValue={today} max={today} required /></label>
    <label>Type<select name="kind" value={kind} onChange={e => setKind(e.target.value)}><option value="MISSED_PUNCH">Missed punch</option><option value="WRONG_TIME">Wrong in/out time</option><option value="WORK_FROM_HOME">Work from home</option></select></label>
    {kind !== 'WORK_FROM_HOME' && <>
      <label>Correct clock-in<input type="time" name="in" required={kind === 'MISSED_PUNCH'} /></label>
      <label>Correct clock-out<input type="time" name="out" required={kind === 'MISSED_PUNCH'} /></label>
    </>}
    <label className="full">Reason<textarea name="reason" rows={3} minLength={3} maxLength={500} required placeholder="What happened?" /></label>
    <p className="note full"><ArrowRight size={16} />Goes to your reporting manager, then HR for sign-off. Up to 3 requests a month; more are flagged to HR.</p>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button className="button secondary" type="button" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button></div>
  </form>;
}
