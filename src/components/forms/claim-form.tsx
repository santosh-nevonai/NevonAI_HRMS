'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, firstIssue } from '@/lib/api-client';
import { todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';

/** Uploads the receipt (if any) to /api/files, then submits the claim. */
export function ClaimForm({ onDone }: { onDone: (submitted: boolean) => void }) {
  const { toast } = useHrms();
  const today = todayIST();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const amount = Number(f.get('amount'));
    if (!amount || amount <= 0) { setError('Enter a valid amount.'); return; }
    setBusy(true); setError('');
    try {
      let receiptFileId: string | undefined;
      const receipt = f.get('receipt');
      if (receipt instanceof File && receipt.size > 0) {
        const upload = new FormData();
        upload.set('file', receipt);
        upload.set('purpose', 'claim-receipt');
        const response = await fetch('/api/files', { method: 'POST', body: upload, credentials: 'same-origin' });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new ApiError(response.status, data?.error?.code ?? 'UPLOAD', data?.error?.message ?? 'The receipt could not be uploaded.');
        receiptFileId = data.id;
      }
      const created = await api<{ reference: string }>('/api/me/claims', {
        body: { category: String(f.get('category')), expenseDate: String(f.get('date')), amount, note: String(f.get('note')).trim(), receiptFileId },
      });
      toast(`Claim ${created.reference} submitted for approval.`);
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="leave-form" onSubmit={submit}>
    <label>Category<select name="category"><option value="TRAVEL">Travel</option><option value="INTERNET">Internet</option><option value="MEALS">Meals</option><option value="LEARNING">Learning</option><option value="EQUIPMENT">Equipment</option><option value="OTHER">Other</option></select></label>
    <label>Expense date<input type="date" name="date" defaultValue={today} max={today} required /></label>
    <label>Amount (₹)<input type="number" name="amount" min={1} max={500000} step="0.01" required /></label>
    <label>Receipt (PDF or image, up to 10 MB)<input type="file" name="receipt" accept="application/pdf,image/png,image/jpeg,image/webp" /></label>
    <label className="full">Note<input name="note" minLength={3} maxLength={300} required placeholder="What was this for?" /></label>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button className="button secondary" type="button" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit claim'}</button></div>
  </form>;
}
