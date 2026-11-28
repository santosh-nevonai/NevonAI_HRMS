'use client';

import { useState } from 'react';
import { CalendarRange, Plus } from 'lucide-react';
import { LeaveRequestForm } from '@/components/forms';
import { PageHeading } from '@/components/layout/page-heading';
import { ApprovalTrail, statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { CardHead, DataTable, ModalBox, Status } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, ApiError } from '@/lib/api-client';
import { dateText, todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { LeaveBalance, LeaveRequestItem } from '@/types/me';

export function Leaves() {
  const page = useCurrentPage();
  const { toast } = useHrms();
  const balances = useApi<{ data: LeaveBalance[] }>('/api/me/leave/balances');
  const requests = useApi<{ data: LeaveRequestItem[] }>('/api/me/leave/requests');
  const [applying, setApplying] = useState(false);
  const today = todayIST();
  const reload = () => { balances.reload(); requests.reload(); };

  async function cancel(item: LeaveRequestItem) {
    if (!window.confirm(`Cancel your ${item.type.name.toLowerCase()} from ${dateText(item.from)}?`)) return;
    try {
      await api(`/api/me/leave/requests/${item.id}/cancel`, { method: 'POST' });
      toast(item.status === 'PENDING' ? 'Request withdrawn.' : 'Leave cancelled and the days returned to your balance.');
      reload();
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not reach the server. Try again.');
    }
  }
  const cancellable = (r: LeaveRequestItem) => r.status === 'PENDING' || ((r.status === 'APPROVED' || r.status === 'PARTIALLY_APPROVED') && r.from > today);

  return <>
    <PageHeading page={page} actions={<button className="button primary" onClick={() => setApplying(true)} disabled={!balances.data}><Plus size={18} /> Apply for leave</button>} />
    {balances.data
      ? <div className="simple-stats four">{balances.data.data.map(type => <div className="card" key={type.code}><span><i className="legend-dot" style={{ background: type.color }} />{type.name}</span><strong>{type.available} day{type.available === 1 ? '' : 's'}</strong><small>{type.taken} taken{type.pending ? ` · ${type.pending} pending` : ''}</small></div>)}</div>
      : <section className="card" style={{ marginBottom: 14 }}><LoadState loading={balances.loading} error={balances.error} onRetry={balances.reload} /></section>}
    <section className="card"><CardHead title="My leave requests" icon={CalendarRange} subtitle="Routed through your reporting line; you’ll be notified when it’s decided" />
      {requests.data
        ? <DataTable head={['Leave type', 'From', 'To', 'Days', 'Reason', 'Approval', 'Status', '']} numeric={[3]} empty="No leave requests yet."
          rows={requests.data.data.map(r => [r.type.name, dateText(r.from), dateText(r.to), r.days, r.reason, <ApprovalTrail key="a" steps={r.approval} />, <Status key="s">{statusLabel(r.status)}</Status>,
            cancellable(r) ? <button key="c" className="button small ghost" onClick={() => cancel(r)}>Cancel</button> : null])} />
        : <LoadState loading={requests.loading} error={requests.error} onRetry={requests.reload} />}
    </section>
    {applying && balances.data && <ModalBox title="Apply for leave" close={() => setApplying(false)}><LeaveRequestForm balances={balances.data.data} onDone={sent => { setApplying(false); if (sent) reload(); }} /></ModalBox>}
  </>;
}
