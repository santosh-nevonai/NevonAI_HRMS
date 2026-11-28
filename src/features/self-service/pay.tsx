'use client';

import { useState } from 'react';
import { Download, FileText, HandCoins, Plus, Receipt } from 'lucide-react';
import { ClaimForm, LoanRequestForm } from '@/components/forms';
import { PageHeading } from '@/components/layout/page-heading';
import { ApprovalTrail, statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { PayslipSheet } from '@/components/shared/payslip-sheet';
import { CardHead, DataTable, Empty, ModalBox, Progress, Status } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { dateText, inr } from '@/lib/utils';
import type { ClaimItem, LoanItem, PayslipDetail, PayslipSummary, TaxDocument } from '@/types/me';

const LOAN_LABEL: Record<string, string> = { SALARY_ADVANCE: 'Salary advance', PERSONAL_LOAN: 'Personal loan', RELOCATION_ADVANCE: 'Relocation advance' };
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function PayslipView({ id }: { id: string }) {
  const slip = useApi<PayslipDetail>(`/api/me/payslips/${id}`);
  if (!slip.data) return <LoadState loading={slip.loading} error={slip.error} onRetry={slip.reload} />;
  return <>
    <PayslipSheet doc={slip.data.document} />
    <p className="muted small" style={{ marginTop: 8 }}>Paid on {dateText(slip.data.payDate)}.</p>
  </>;
}

export function Pay() {
  const page = useCurrentPage();
  const payslips = useApi<{ data: PayslipSummary[] }>('/api/me/payslips');
  const claims = useApi<{ data: ClaimItem[] }>('/api/me/claims');
  const loans = useApi<{ data: LoanItem[] }>('/api/me/loans');
  const tax = useApi<{ data: TaxDocument[] }>('/api/me/tax-documents');
  const [selected, setSelected] = useState<string | null>(null);
  const [modal, setModal] = useState<'claim' | 'loan' | null>(null);
  const slipId = selected ?? payslips.data?.data[0]?.id ?? null;

  return <>
    <PageHeading page={page} actions={<>
      <button className="button secondary" onClick={() => setModal('loan')}><HandCoins size={17} /> Request advance</button>
      <button className="button primary" onClick={() => setModal('claim')}><Plus size={18} /> Submit claim</button>
    </>} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="Payslip" icon={Receipt} action={payslips.data?.data.length ? <div className="button-row">
        <select aria-label="Month" value={slipId ?? ''} onChange={e => setSelected(e.target.value)}>{payslips.data.data.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        {slipId && <a className="button small secondary" href={`/api/me/payslips/${slipId}/pdf`} download><Download size={15} /> PDF</a>}</div> : undefined} />
        <div className="card-body">
          {!payslips.data ? <LoadState loading={payslips.loading} error={payslips.error} onRetry={payslips.reload} />
            : slipId ? <PayslipView key={slipId} id={slipId} /> : <Empty icon={Receipt}>No payslips published yet.</Empty>}
        </div>
      </section>
      <div className="stack">
        <section className="card"><CardHead title="My claims" icon={Receipt} />
          {claims.data ? (claims.data.data.length ? <div className="list">{claims.data.data.map(c => <div className="list-row" key={c.id} style={{ alignItems: 'flex-start' }}>
            <div><strong>{titleCase(c.category)} · {inr(c.amount)}</strong><small>{c.reference} · {dateText(c.expenseDate)} · {c.note}</small>{c.approval.length > 0 && <div style={{ marginTop: 6 }}><ApprovalTrail steps={c.approval} /></div>}</div>
            <span className="push"><Status>{statusLabel(c.status)}</Status></span></div>)}</div> : <Empty icon={Receipt}>No claims yet.</Empty>)
            : <LoadState loading={claims.loading} error={claims.error} onRetry={claims.reload} />}
        </section>
        <section className="card"><CardHead title="Loans & advances" icon={HandCoins} />
          {loans.data ? (loans.data.data.length ? <DataTable head={['Reference', 'Type', 'Amount', 'Repaid', 'Status']} numeric={[2]}
            rows={loans.data.data.map(l => [l.reference, LOAN_LABEL[l.type] ?? l.type, inr(l.amount), <span key="p" style={{ display: 'block', minWidth: 120 }}><Progress value={l.tenureMonths ? l.instalmentsPaid / l.tenureMonths * 100 : 0} label="Repaid" /></span>, <Status key="s">{statusLabel(l.status)}</Status>])} />
            : <div className="card-body muted small">No loans or advances.</div>) : <LoadState loading={loans.loading} error={loans.error} onRetry={loans.reload} />}
        </section>
        <section className="card"><CardHead title="Tax documents" icon={FileText} />
          {tax.data ? (tax.data.data.length ? <div className="list">{tax.data.data.map(t => <div className="list-row" key={t.id}><span>{t.title}</span>{t.fileId && <a className="button small ghost push" href={`/api/files/${t.fileId}`} aria-label={`Download ${t.title}`}><Download size={14} /></a>}</div>)}</div>
            : <div className="card-body muted small">Form 16 and other tax documents appear here once payroll publishes them.</div>) : <LoadState loading={tax.loading} error={tax.error} onRetry={tax.reload} />}
        </section>
      </div>
    </div>
    {modal === 'claim' && <ModalBox title="Submit a claim" close={() => setModal(null)}><ClaimForm onDone={sent => { setModal(null); if (sent) claims.reload(); }} /></ModalBox>}
    {modal === 'loan' && <ModalBox title="Request an advance or loan" close={() => setModal(null)}><LoanRequestForm onDone={sent => { setModal(null); if (sent) loans.reload(); }} /></ModalBox>}
  </>;
}
