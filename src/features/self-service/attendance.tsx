'use client';

import { useState } from 'react';
import { LogIn, LogOut, MapPin } from 'lucide-react';
import { OvertimeForm, RegularizationForm } from '@/components/forms';
import { PageHeading } from '@/components/layout/page-heading';
import { ApprovalTrail, statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { DataTable, ModalBox, Stats, Status, Tabs } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { clockText, dateText, minutesText } from '@/lib/utils';
import type { AttendanceLog, RegularizationList } from '@/types/me';
import type { OvertimeItem } from '@/types/time';
import { placeText, useClock } from './use-attendance';

export function Attendance() {
  const page = useCurrentPage();
  const log = useApi<AttendanceLog>('/api/me/attendance');
  const regs = useApi<RegularizationList>('/api/me/regularizations');
  const overtime = useApi<{ data: OvertimeItem[] }>('/api/me/overtime');
  const [tab, setTab] = useState<'log' | 'reg' | 'ot'>('log');
  const [regularizing, setRegularizing] = useState(false);
  const [loggingOt, setLoggingOt] = useState(false);
  const data = log.data;
  const { clock, busy } = useClock(Boolean(data?.today.clockedIn), log.reload);
  const current = data?.today.current;

  return <>
    <PageHeading page={page} actions={<>
      <button className="button secondary" onClick={() => setLoggingOt(true)}>Log overtime</button>
      <button className="button secondary" onClick={() => setRegularizing(true)}>Regularize</button>
      <button className="button primary" onClick={clock} disabled={busy || !data}>{data?.today.clockedIn ? <LogOut size={17} /> : <LogIn size={17} />} {busy ? 'Recording…' : data?.today.clockedIn ? 'Clock out' : 'Clock in'}</button>
    </>} />
    <Stats items={[
      { label: 'Current status', value: data ? (data.today.clockedIn ? 'Clocked in' : 'Clocked out') : '—', hint: placeText(current) ?? undefined },
      { label: 'Today’s session', value: current ? minutesText(current.minutes) : '0h 00m', hint: current ? `${clockText(current.clockInLocal)} – ${current.clockOutLocal ? clockText(current.clockOutLocal) : 'now'}` : undefined },
      { label: 'Last week’s daily average', value: minutesText(data?.lastWeek.averageMinutes ?? 0) },
    ]} />
    <section className="card">
      <Tabs label="Attendance" value={tab} onChange={setTab} tabs={[{ id: 'log', label: 'Attendance log' }, { id: 'reg', label: 'Regularization requests', count: regs.data?.data.length }, { id: 'ot', label: 'My overtime', count: overtime.data?.data.length }]} />
      {tab === 'log'
        ? (data ? <DataTable head={['Date', 'Clock-in', 'Clock-out', 'Worked time', 'Location']} empty="No attendance in the last 30 days."
          rows={data.records.map(r => [dateText(r.date, { weekday: 'short', day: 'numeric', month: 'short' }), clockText(r.clockInLocal),
            r.missedPunch ? <Status key="m" tone="warn">Missed punch · Regularize</Status> : r.open ? 'In progress' : clockText(r.clockOutLocal),
            r.missedPunch ? '—' : minutesText(r.minutes),
            r.insideGeofence === false
              ? <Status key="g" tone="warn">{`${placeText(r) ?? 'Outside geofence'} · Approval needed`}</Status>
              : <span key="g" className="geo" style={{ marginTop: 0 }}><MapPin size={13} />{placeText(r)}</span>])} />
          : <LoadState loading={log.loading} error={log.error} onRetry={log.reload} />)
        : tab === 'ot' ? (overtime.data ? <DataTable head={['Date', 'Hours', 'Reason', 'Status']} numeric={[1]} empty="No overtime logged." rows={overtime.data.data.map(o => [dateText(o.date), o.hours, o.reason, <Status key="s">{o.paidInPeriod ? 'Paid' : statusLabel(o.status)}</Status>])} /> : <LoadState loading={overtime.loading} error={overtime.error} onRetry={overtime.reload} />)
        : (regs.data ? <>
          <div className="card-body muted small">{regs.data.usedThisMonth} of {regs.data.monthlyLimit} requests used this month.</div>
          <DataTable head={['Date', 'Type', 'Corrected times', 'Reason', 'Approval', 'Status']} empty="No regularization requests yet."
            rows={regs.data.data.map(r => [dateText(r.date), r.kindLabel, r.requestedIn || r.requestedOut ? `${clockText(r.requestedIn)} – ${clockText(r.requestedOut)}` : '—', r.reason, <ApprovalTrail key="a" steps={r.approval} />, <Status key="s">{statusLabel(r.status)}</Status>])} />
        </> : <LoadState loading={regs.loading} error={regs.error} onRetry={regs.reload} />)}
    </section>
    {loggingOt && <ModalBox title="Log overtime" close={() => setLoggingOt(false)}><OvertimeForm onDone={sent => { setLoggingOt(false); if (sent) { overtime.reload(); setTab('ot'); } }} /></ModalBox>}
    {regularizing && <ModalBox title="Regularize attendance" close={() => setRegularizing(false)}><RegularizationForm onDone={sent => { setRegularizing(false); if (sent) { regs.reload(); setTab('reg'); } }} /></ModalBox>}
  </>;
}
