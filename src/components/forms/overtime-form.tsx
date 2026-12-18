'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';

export function OvertimeForm({ onDone }: { onDone: (submitted: boolean) => void }) {
  const { toast } = useHrms();
  const today = todayIST();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      await api('/api/overtime', { body: { date: String(f.get('date')), hours: Number(f.get('hours')), reason: String(f.get('reason')).trim() } });
      toast('Overtime logged and sent to your manager.');
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="leave-form" onSubmit={submit}>
    <label>Date<input type="date" name="date" defaultValue={today} max={today} required /></label>
    <label>Hours<input type="number" name="hours" min={0.5} max={12} step={0.5} placeholder="e.g. 2" required /></label>
    <label className="full">What did you work on?<input name="reason" required minLength={3} maxLength={300} placeholder="e.g. Release cut-over" /></label>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button className="button secondary" type="button" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Log overtime'}</button></div>
  </form>;
}
