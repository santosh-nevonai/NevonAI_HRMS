'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { useHrms } from '@/providers/hrms-provider';

export function LoanRequestForm({ onDone }: { onDone: (submitted: boolean) => void }) {
  const { toast } = useHrms();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const created = await api<{ reference: string }>('/api/me/loans', {
        body: { type: String(f.get('type')), amount: Number(f.get('amount')), tenureMonths: Number(f.get('tenure')), reason: String(f.get('reason')).trim() },
      });
      toast(`Request ${created.reference} sent to your manager.`);
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="leave-form" onSubmit={submit}>
    <label>Type<select name="type"><option value="SALARY_ADVANCE">Salary advance</option><option value="PERSONAL_LOAN">Personal loan</option><option value="RELOCATION_ADVANCE">Relocation advance</option></select></label>
    <label>Amount (₹)<input type="number" name="amount" min={1000} step="500" required /></label>
    <label>Repay over (months)<input type="number" name="tenure" min={1} max={24} defaultValue={6} required /></label>
    <label className="full">Reason<input name="reason" minLength={3} maxLength={300} required /></label>
    <p className="note full">Up to three months’ CTC. Approved by your manager, HR Admin and Finance; EMIs are deducted from payroll.</p>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button className="button secondary" type="button" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button></div>
  </form>;
}
