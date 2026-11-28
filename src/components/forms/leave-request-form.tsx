'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { LeaveBalance } from '@/types/me';

/** Apply for leave. The server checks dates, overlaps and the balance, and routes the request. */
export function LeaveRequestForm({ balances, onDone }: { balances: LeaveBalance[]; onDone: (submitted: boolean) => void }) {
  const { toast } = useHrms();
  const today = todayIST();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const from = String(f.get('from')), to = String(f.get('to'));
    if (to < from) { setError('The end date must be on or after the start date.'); return; }
    setBusy(true); setError('');
    try {
      const created = await api<{ days: number; approval: { approver: string | null; label: string }[] }>('/api/me/leave/requests', {
        body: { leaveTypeCode: String(f.get('type')), from, to, reason: String(f.get('reason')).trim() },
      });
      const first = created.approval[0];
      toast(`Leave request for ${created.days} day${created.days === 1 ? '' : 's'} sent to ${first?.approver ?? first?.label ?? 'your approver'}.`);
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="leave-form" onSubmit={submit}>
    <label className="full">Leave type<select name="type" required>{balances.map(t => <option key={t.code} value={t.code} disabled={t.available <= 0}>{t.name} · {t.available} day{t.available === 1 ? '' : 's'} available</option>)}</select></label>
    <label>From<input type="date" name="from" defaultValue={today} required /></label>
    <label>To<input type="date" name="to" defaultValue={today} required /></label>
    <label className="full">Reason<textarea name="reason" rows={3} minLength={3} maxLength={500} required placeholder="Enter a reason for your request" /></label>
    <p className="note full"><ArrowRight size={16} />Goes to your reporting manager, then HR (plus your department head for 4 or more days). Weekends and holidays aren’t counted. Sick leave can be back-dated by up to 7 days.</p>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button className="button secondary" type="button" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button></div>
  </form>;
}
