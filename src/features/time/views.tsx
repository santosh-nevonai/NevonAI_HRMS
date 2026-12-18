'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, CalendarClock, CalendarRange, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, FileSearch, MapPin, Plus, Save, Send, ShieldAlert, Timer, Upload } from 'lucide-react';
import { PageHeading } from '@/components/layout/page-heading';
import { ApprovalTrail, statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { ReadOnlyNote } from '@/components/shared/masked';
import { NameTag } from '@/components/shared/person';
import { CardHead, ChartCard, DataTable, Empty, HBarChart, ModalBox, Stats, Status, Tabs } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { clockText, dateText, inr, minutesText, todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { Alerts, Geofence, Inbox, InboxItem, LeaveCalendar as LeaveCalendarData, LeaveTypeDef, OvertimeList, RegularizationReport, RosterWeek, ShiftDef, TeamDay } from '@/types/time';

const errorText = (err: unknown) => firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.');
const shiftMonth = (month: string, by: number) => { const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)); return d.toISOString().slice(0, 7); };
const shiftDay = (iso: string, by: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + by); return d.toISOString().slice(0, 10); };
const monthLabel = (month: string) => dateText(`${month}-01`, { month: 'long', year: 'numeric' });
const CLAIM_LABEL: Record<string, string> = { TRAVEL: 'Travel', INTERNET: 'Internet', MEALS: 'Meals', LEARNING: 'Learning', EQUIPMENT: 'Equipment', OTHER: 'Other' };
const REG_LABEL: Record<string, string> = { MISSED_PUNCH: 'Missed punch', WRONG_TIME: 'Wrong in/out time', WORK_FROM_HOME: 'Work from home' };

/* ───────────── Approvals inbox ───────────── */
type Mode = 'approve' | 'reject' | 'partial';

function itemFacts(item: InboxItem) {
  const d = item.detail;
  switch (item.subjectType) {
    case 'leave_request': return `${d.leaveType?.name} · ${dateText(d.from!)}${d.to !== d.from ? ` – ${dateText(d.to!)}` : ''} · ${d.days} working day${d.days === 1 ? '' : 's'} · “${d.reason}”`;
    case 'regularization': return `${REG_LABEL[d.kind ?? ''] ?? d.kind} on ${dateText(d.date!)}${d.requestedIn || d.requestedOut ? ` · ${clockText(d.requestedIn ?? null)} – ${clockText(d.requestedOut ?? null)}` : ''} · “${d.reason}”`;
    case 'claim': return `${d.reference} · ${CLAIM_LABEL[d.category ?? ''] ?? d.category} · ${inr(d.amount ?? 0)} on ${dateText(d.expenseDate!)} · “${d.note}”`;
    case 'loan': return `${d.reference} · ${inr(d.amount ?? 0)} over ${d.tenureMonths} months · “${d.reason}”`;
    case 'overtime': return `${d.hours} h on ${dateText(d.date!)} · “${d.reason}”`;
    default: return item.summary;
  }
}

export function Approvals() {
  const page = useCurrentPage();
  const { toast } = useHrms();
  const [queue, setQueue] = useState<'pending' | 'escalated' | 'done'>('pending');
  const [kind, setKind] = useState('');
  const inbox = useApi<Inbox>(`/api/approvals?queue=${queue}${kind ? `&kind=${kind}` : ''}`);
  const [deciding, setDeciding] = useState<{ item: InboxItem; mode: Mode } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deciding) return;
    const f = new FormData(event.currentTarget);
    const remarks = String(f.get('remarks') ?? '').trim();
    const dates = f.getAll('dates').map(String);
    if (deciding.mode === 'reject' && !remarks) { setError('Remarks are required when rejecting.'); return; }
    setBusy(true); setError('');
    try {
      const path = `/api/approvals/${deciding.item.id}/${deciding.item.current?.escalated ? 'override' : 'decision'}`;
      const result = await api<{ status: string; finished: boolean }>(path, { body: { decision: deciding.mode, remarks: remarks || undefined, dates: deciding.mode === 'partial' ? dates : undefined } });
      toast(result.finished ? `${deciding.item.kindLabel} ${statusLabel(result.status).toLowerCase()}.` : 'Approved — sent to the next approver.');
      setDeciding(null);
      inbox.reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const counts = inbox.data?.counts;
  return <>
    <PageHeading page={page} actions={<select aria-label="Request type" value={kind} onChange={e => setKind(e.target.value)}>
      <option value="">All request types</option><option value="leave">Leave</option><option value="regularization">Regularization</option><option value="overtime">Overtime</option><option value="expense">Expense claims</option><option value="loan">Loans & advances</option>
    </select>} />
    <ReadOnlyNote module="time" action="approve" />
    <Stats items={[
      { label: 'Waiting for you', value: counts?.pending ?? '—', icon: ClipboardCheck },
      { label: 'Escalated (SLA breached)', value: counts?.escalated ?? '—', icon: ShieldAlert, hint: 'Moved to you from the next node down the tree', trend: counts?.escalated ? 'down' : undefined },
      { label: 'Showing', value: inbox.data?.data.length ?? '—', hint: queue === 'done' ? 'Decided by you' : undefined },
    ]} />
    <section className="card">
      <Tabs label="Approval queues" value={queue} onChange={setQueue} tabs={[{ id: 'pending', label: 'Pending', count: counts?.pending }, { id: 'escalated', label: 'Escalated', count: counts?.escalated }, { id: 'done', label: 'Decided by me' }]} />
      {!inbox.data ? <LoadState loading={inbox.loading} error={inbox.error} onRetry={inbox.reload} />
        : !inbox.data.data.length ? <Empty icon={ClipboardCheck}>{queue === 'done' ? 'You haven’t decided anything yet.' : 'Nothing here — you’re all caught up.'}</Empty>
        : <div className="list">{inbox.data.data.map(item => <div key={item.id} className="list-row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 210, flex: '1 1 210px' }}><NameTag name={item.requester.name} sub={`${item.requester.code} · ${dateText(item.submittedAt.slice(0, 10))}`} /></div>
          <div style={{ flex: '2 1 320px', display: 'grid', gap: 7 }}>
            <div className="chips"><span className="chip">{item.kindLabel}</span></div>
            <span className="small">{itemFacts(item)}</span>
            {item.detail.receiptFileId && <a className="text-button small" href={`/api/files/${item.detail.receiptFileId}`}>View receipt</a>}
            <ApprovalTrail steps={item.chain} />
            {item.myDecision?.remarks && <span className="muted small">Your remarks: {item.myDecision.remarks}</span>}
          </div>
          <div style={{ display: 'grid', gap: 7, justifyItems: 'end', marginLeft: 'auto' }}>
            {queue === 'done' ? <Status>{statusLabel(item.status)}</Status>
              : item.current?.escalated ? <Status tone="bad">Escalated to you</Status>
              : item.current?.hoursLeft !== null && item.current?.hoursLeft !== undefined ? <Status tone={item.current.hoursLeft < 0 ? 'bad' : item.current.hoursLeft < 12 ? 'warn' : 'info'}>{item.current.hoursLeft < 0 ? `SLA breached ${-item.current.hoursLeft}h ago` : `SLA: ${item.current.hoursLeft}h left`}</Status> : null}
            {queue !== 'done' && <div className="button-row">
              {item.subjectType === 'leave_request' && (item.detail.workingDates?.length ?? 0) > 1 && <button className="button small ghost" onClick={() => { setError(''); setDeciding({ item, mode: 'partial' }); }}>Partial</button>}
              <button className="button small danger" onClick={() => { setError(''); setDeciding({ item, mode: 'reject' }); }}>Reject</button>
              <button className="button small primary" onClick={() => { setError(''); setDeciding({ item, mode: 'approve' }); }}><Check size={15} />{item.current?.escalated ? 'Override & approve' : 'Approve'}</button>
            </div>}
          </div>
        </div>)}</div>}
    </section>
    {deciding && <ModalBox title={{ approve: 'Approve request', reject: 'Reject request', partial: 'Approve some dates' }[deciding.mode]} close={() => setDeciding(null)}>
      <form className="form-grid" onSubmit={decide}>
        <div className="full"><NameTag name={deciding.item.requester.name} sub={deciding.item.kindLabel} /><p className="small" style={{ marginTop: 8 }}>{itemFacts(deciding.item)}</p></div>
        {deciding.mode === 'partial' && <fieldset className="full" style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 6 }}><legend className="field" style={{ marginBottom: 6 }}>Dates to approve</legend>
          {deciding.item.detail.workingDates?.map(d => <label className="radio-row" key={d}><input type="checkbox" name="dates" value={d} className="check" />{dateText(d, { weekday: 'short', day: 'numeric', month: 'short' })}</label>)}</fieldset>}
        <label className="full">Remarks {deciding.mode === 'reject' ? '(required)' : '(optional)'}<textarea name="remarks" rows={3} maxLength={500} placeholder="Shown to the employee and kept in the audit trail" /></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setDeciding(null)}>Cancel</button>
          <button className={'button ' + (deciding.mode === 'reject' ? 'danger' : 'primary')} disabled={busy}>{busy ? 'Saving…' : deciding.mode === 'reject' ? 'Reject' : 'Confirm'}</button></div>
      </form>
    </ModalBox>}
  </>;
}

/* ───────────── Team leave calendar ───────────── */
export function LeaveCalendar() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const cal = useApi<LeaveCalendarData>(`/api/leave/calendar?month=${month}`);
  const types = useApi<{ data: LeaveTypeDef[] }>(can('time', 'edit') ? '/api/leave/types' : null);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState('');
  const data = cal.data;
  const overlap = new Set(data?.overlaps.map(o => o.date));

  async function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setError('');
    try {
      await api('/api/leave/balances/adjust', { body: { employeeId: String(f.get('employee')), leaveTypeCode: String(f.get('type')), year: Number(month.slice(0, 4)), days: Number(f.get('days')), note: String(f.get('note')) } });
      toast('Leave balance adjusted.'); setAdjusting(false);
    } catch (err) { setError(errorText(err)); }
  }

  return <>
    <PageHeading page={page} actions={can('time', 'edit') && <button className="button secondary" onClick={() => setAdjusting(true)} disabled={!data}><Plus size={16} /> Adjust a balance</button>} />
    {data && data.overlaps.length > 0 && <p className="note warn" style={{ marginBottom: 14 }}><AlertTriangle size={16} />Two or more people are away on {data.overlaps.map(o => dateText(o.date, { day: 'numeric', month: 'short' })).join(', ')}. Check coverage before approving more leave.</p>}
    <section className="card">
      <CardHead title={monthLabel(month)} icon={CalendarRange} action={<div className="button-row">
        <div className="legend-row"><span><i className="swatch cal-cell leave ok" style={{ height: 12 }} />Approved</span><span><i className="swatch cal-cell leave" style={{ height: 12 }} />Pending</span><span><i className="swatch cal-cell holiday" style={{ height: 12 }} />Holiday</span><span><i className="swatch cal-cell clash" style={{ height: 12 }} />Overlap</span></div>
        <div className="calendar-buttons"><button className="icon-button" aria-label="Previous month" onClick={() => setMonth(m => shiftMonth(m, -1))}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Next month" onClick={() => setMonth(m => shiftMonth(m, 1))}><ChevronRight size={18} /></button></div>
      </div>} />
      {!data ? <LoadState loading={cal.loading} error={cal.error} onRetry={cal.reload} /> : !data.rows.length ? <Empty icon={CalendarRange}>No one in your scope.</Empty> :
        <div className="table-scroll"><table className="grid-table">
          <thead><tr><th>Employee</th>{data.days.map(d => <th key={d.date} style={{ minWidth: 30, padding: '7px 2px' }}>{Number(d.date.slice(8))}<br /><span style={{ fontWeight: 500, fontSize: 11 }}>{'SMTWTFS'[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</span></th>)}</tr></thead>
          <tbody>{data.rows.map(r => <tr key={r.employee.id}><td><NameTag name={r.employee.name} sub={r.employee.department} /></td>{data.days.map(d => {
            const leave = r.leaves.find(l => l.dates.includes(d.date));
            const cls = ['cal-cell', d.weekend && 'weekend', d.holiday && 'holiday', leave && 'leave', leave && leave.status !== 'PENDING' && 'ok', leave && overlap.has(d.date) && 'clash'].filter(Boolean).join(' ');
            return <td key={d.date} style={{ padding: 2 }}><div className={cls} title={leave ? `${r.employee.name} — ${leave.type.name} (${statusLabel(leave.status).toLowerCase()})` : d.holiday ?? undefined} /></td>;
          })}</tr>)}</tbody>
        </table></div>}
    </section>
    {adjusting && data && <ModalBox title="Adjust a leave balance" close={() => setAdjusting(false)}>
      <form className="form-grid" onSubmit={adjust}>
        <label className="full">Employee<select name="employee">{data.rows.map(r => <option key={r.employee.id} value={r.employee.id}>{r.employee.name} · {r.employee.code}</option>)}</select></label>
        <label>Leave type<select name="type">{types.data?.data.filter(t => t.isActive).map(t => <option key={t.code} value={t.code}>{t.name}</option>)}</select></label>
        <label>Days (+ credit, − debit)<input name="days" type="number" step="0.5" min={-60} max={60} required /></label>
        <label className="full">Reason<input name="note" required minLength={3} maxLength={300} placeholder="e.g. Comp-off for weekend release" /></label>
        <p className="note full">Applies to {month.slice(0, 4)}. Recorded in the leave ledger and the audit trail.</p>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setAdjusting(false)}>Cancel</button><button className="button primary">Save adjustment</button></div>
      </form>
    </ModalBox>}
  </>;
}

/* ───────────── Shifts & roster ───────────── */
export function Roster() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [week, setWeek] = useState(todayIST());
  const roster = useApi<RosterWeek>(`/api/roster?week=${week}`);
  const shifts = useApi<{ data: ShiftDef[] }>('/api/shifts');
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftDef | 'new' | null>(null);
  const [error, setError] = useState('');
  const editable = can('time', 'edit');
  const codes = [...(shifts.data?.data.filter(s => s.isActive).map(s => s.code) ?? []), 'OFF'];
  const data = roster.data;

  function cycle(employeeId: string, date: string, current: string | null) {
    if (!editable) return;
    const key = `${employeeId}|${date}`;
    const now = changes[key] ?? current ?? 'OFF';
    const next = codes[(codes.indexOf(now) + 1) % codes.length];
    setChanges(c => ({ ...c, [key]: next }));
  }
  async function save() {
    setBusy(true);
    try {
      await api('/api/roster', { method: 'PUT', body: { cells: Object.entries(changes).map(([k, code]) => { const [employeeId, date] = k.split('|'); return { employeeId, date, code }; }) } });
      toast('Roster saved (unpublished changes).'); setChanges({}); roster.reload();
    } catch (err) { toast(errorText(err)); } finally { setBusy(false); }
  }
  async function publish() {
    setBusy(true);
    try {
      const r = await api<{ people: number }>('/api/roster/publish', { body: { week: data!.weekStart } });
      toast(`Roster published to ${r.people} people.`); roster.reload();
    } catch (err) { toast(errorText(err)); } finally { setBusy(false); }
  }
  async function saveShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { code: String(f.get('code')), name: String(f.get('name')), startTime: String(f.get('start')), endTime: String(f.get('end')), graceMinutes: Number(f.get('grace')), isActive: f.get('active') === 'on' };
    setError('');
    try {
      if (editingShift === 'new') await api('/api/shifts', { body }); else await api(`/api/shifts/${editingShift!.id}`, { method: 'PATCH', body });
      toast('Shift saved.'); setEditingShift(null); shifts.reload();
    } catch (err) { setError(errorText(err)); }
  }

  const pending = Object.keys(changes).length;
  const current = editingShift && editingShift !== 'new' ? editingShift : null;
  return <>
    <PageHeading page={page} actions={editable && data && <>
      <button className="button secondary" onClick={save} disabled={!pending || busy}><Save size={16} /> Save{pending ? ` (${pending})` : ''}</button>
      <button className="button primary" onClick={publish} disabled={busy || pending > 0 || data.published}><Send size={16} /> {data.published ? 'Published' : 'Publish week'}</button>
    </>} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card">
        <CardHead title={data ? `Week of ${dateText(data.weekStart, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Roster'} icon={CalendarClock}
          subtitle={editable ? 'Click a cell to cycle through shifts and week off, then save' : undefined}
          action={<div className="button-row">{data && <Status tone={data.published ? 'ok' : 'warn'}>{data.published ? 'Published' : 'Draft'}</Status>}
            <div className="calendar-buttons"><button className="icon-button" aria-label="Previous week" onClick={() => { setChanges({}); setWeek(w => shiftDay(w, -7)); }}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Next week" onClick={() => { setChanges({}); setWeek(w => shiftDay(w, 7)); }}><ChevronRight size={18} /></button></div></div>} />
        {!data ? <LoadState loading={roster.loading} error={roster.error} onRetry={roster.reload} /> :
          <div className="table-scroll"><table className="grid-table"><thead><tr><th>Employee</th>{data.days.map(d => <th key={d}>{dateText(d, { weekday: 'short', day: 'numeric' })}</th>)}</tr></thead>
            <tbody>{data.rows.map(r => <tr key={r.employee.id}><td><NameTag name={r.employee.name} sub={r.employee.department} /></td>{r.days.map(d => {
              const changed = changes[`${r.employee.id}|${d.date}`];
              const code = changed ?? d.code;
              if (d.leave) return <td key={d.date}><span className="shift l">Leave</span></td>;
              if (d.holiday) return <td key={d.date}><span className="shift o" title={d.holiday}>Hol</span></td>;
              return <td key={d.date}><button className={'shift ' + (code === 'OFF' || !code ? 'o' : code.toLowerCase())} style={{ border: 0, outline: changed ? '2px solid var(--primary)' : undefined }} disabled={!editable} onClick={() => cycle(r.employee.id, d.date, d.code)} aria-label={`${r.employee.name}, ${d.date}: ${code ?? 'not set'}`}>{code === 'OFF' ? 'Off' : code ?? '—'}</button></td>;
            })}</tr>)}</tbody></table></div>}
      </section>
      <section className="card">
        <CardHead title="Shift definitions" icon={Clock3} action={editable && <button className="button small secondary" onClick={() => setEditingShift('new')}><Plus size={14} /> Shift</button>} />
        {!shifts.data ? <LoadState loading={shifts.loading} error={shifts.error} onRetry={shifts.reload} /> :
          <div className="list">{shifts.data.data.map(s => <div className="list-row" key={s.id}><span className={'shift ' + s.code.toLowerCase()}>{s.code}</span><div><strong>{s.name}{!s.isActive && ' (inactive)'}</strong><small>{clockText(s.startTime)} – {clockText(s.endTime)} · grace {s.graceMinutes} min</small></div>
            {editable && <button className="button small ghost push" onClick={() => setEditingShift(s)}>Edit</button>}</div>)}</div>}
      </section>
    </div>
    {editingShift && <ModalBox title={current ? `Edit ${current.name}` : 'New shift'} close={() => setEditingShift(null)}>
      <form className="form-grid" onSubmit={saveShift}>
        <label>Code<input name="code" required maxLength={10} defaultValue={current?.code} readOnly={Boolean(current)} /></label>
        <label>Name<input name="name" required maxLength={80} defaultValue={current?.name} /></label>
        <label>Starts<input name="start" type="time" required defaultValue={current?.startTime ?? '09:00'} /></label>
        <label>Ends<input name="end" type="time" required defaultValue={current?.endTime ?? '18:00'} /></label>
        <label>Grace (minutes)<input name="grace" type="number" min={0} max={120} required defaultValue={current?.graceMinutes ?? 10} /></label>
        <label style={{ alignContent: 'end' }}><span className="switch"><input type="checkbox" name="active" defaultChecked={current?.isActive ?? true} /><i />Active</span></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setEditingShift(null)}>Cancel</button><button className="button primary">Save shift</button></div>
      </form>
    </ModalBox>}
  </>;
}

/* ───────────── Overtime ───────────── */
export function Overtime() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const list = useApi<OvertimeList>('/api/overtime');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');

  async function decide(id: string, decision: 'approve' | 'reject', note?: string) {
    try {
      await api(`/api/overtime/${id}/decision`, { body: { decision, remarks: note } });
      toast(decision === 'approve' ? 'Overtime approved.' : 'Overtime rejected.');
      setRejecting(null); setRemarks(''); list.reload();
    } catch (err) { toast(errorText(err)); }
  }

  const t = list.data?.totals;
  return <>
    <PageHeading page={page} />
    <Stats items={[{ label: 'Pending approval', value: t ? `${t.pending} h` : '—', icon: Timer }, { label: 'Approved', value: t ? `${t.approved} h` : '—' }, { label: 'Paid', value: t ? `${t.paid} h` : '—', hint: 'Settled in payroll' }]} />
    <section className="card"><CardHead title="Overtime entries" icon={Timer} subtitle="Employees log overtime from their Attendance page" />
      {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} /> :
        <DataTable head={['Employee', 'Date', 'Shift', 'Hours', 'Reason', 'Status', '']} numeric={[3]} empty="No overtime logged."
          rows={list.data.data.map(o => [<NameTag key="p" name={o.employee?.name ?? ''} sub={o.employee?.code} />, dateText(o.date), o.shift?.name ?? '—', o.hours, o.reason,
            <Status key="s">{o.paidInPeriod ? 'Paid' : statusLabel(o.status)}</Status>,
            o.status === 'PENDING' && can('time', 'approve') ? <div key="b" className="button-row"><button className="button small danger" onClick={() => setRejecting(o.id)}>Reject</button><button className="button small primary" onClick={() => decide(o.id, 'approve')}>Approve</button></div> : null])} />}
    </section>
    {rejecting && <ModalBox title="Reject overtime" close={() => setRejecting(null)}>
      <form className="form-grid" onSubmit={e => { e.preventDefault(); void decide(rejecting, 'reject', remarks); }}>
        <label className="full">Remarks (required)<textarea rows={3} required minLength={3} value={remarks} onChange={e => setRemarks(e.target.value)} /></label>
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setRejecting(null)}>Cancel</button><button className="button danger">Reject</button></div>
      </form>
    </ModalBox>}
  </>;
}

/* ───────────── Attendance reports & time settings ───────────── */
const DAY_STATUS: Record<string, string> = { PRESENT: 'Present', WORKING: 'Working', MISSED_PUNCH: 'Missed punch', ON_LEAVE: 'On leave', ABSENT: 'Absent', HOLIDAY: 'Holiday', WEEKEND: 'Weekend', UPCOMING: '—' };

function TeamDayTab() {
  const [date, setDate] = useState(todayIST());
  const day = useApi<TeamDay>(`/api/attendance?date=${date}`);
  const d = day.data;
  return <>
    <div className="card-body button-row"><input type="date" aria-label="Date" value={date} max={todayIST()} onChange={e => setDate(e.target.value || todayIST())} />{d?.holiday && <Status tone="info">{d.holiday}</Status>}</div>
    {!d ? <LoadState loading={day.loading} error={day.error} onRetry={day.reload} /> : <>
      <div className="card-body muted small">{d.summary.present} present · {d.summary.onLeave} on leave · {d.summary.absent} absent · {d.summary.outsideGeofence} outside geofence · {d.summary.total} in scope</div>
      <DataTable head={['Employee', 'Status', 'Clock-in', 'Clock-out', 'Worked', 'Location']} empty="No one in your scope."
        rows={d.rows.map(r => [<NameTag key="p" name={r.employee.name} sub={`${r.employee.code} · ${r.employee.department}`} />,
          <Status key="s" tone={r.status === 'ABSENT' ? 'bad' : r.status === 'ON_LEAVE' || r.status === 'MISSED_PUNCH' ? 'warn' : r.status === 'PRESENT' || r.status === 'WORKING' ? 'ok' : 'info'}>{r.leave ? `On leave · ${r.leave}` : DAY_STATUS[r.status] ?? r.status}</Status>,
          clockText(r.clockIn), r.status === 'WORKING' ? 'Working' : r.status === 'MISSED_PUNCH' ? 'Missed punch' : clockText(r.clockOut), r.minutes ? minutesText(r.minutes) : '—',
          r.insideGeofence === null ? <span key="l" className="muted small">{r.source === 'IMPORT' ? 'Imported' : r.source === 'REGULARIZED' ? 'Regularized' : r.clockIn ? 'Not shared' : '—'}</span>
            : <span key="l" className="geo" style={{ marginTop: 0 }}><MapPin size={13} />{r.insideGeofence ? r.place : `Outside (${((r.distanceM ?? 0) / 1000).toFixed(1)} km)`}</span>])} />
    </>}
  </>;
}

function RegularizationTab() {
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const report = useApi<RegularizationReport>(`/api/attendance/reports/regularization?month=${month}`);
  const r = report.data;
  return <>
    <div className="card-body button-row"><input type="month" aria-label="Month" value={month} max={todayIST().slice(0, 7)} onChange={e => setMonth(e.target.value || todayIST().slice(0, 7))} />{r && <span className="muted small">{r.workingDays} working days so far</span>}</div>
    {!r ? <LoadState loading={report.loading} error={report.error} onRetry={report.reload} /> : <div className="two-grid" style={{ marginTop: 0, padding: '0 14px 14px' }}>
      <DataTable head={['Department', 'People', 'Requests', 'Approved', 'Rejected', 'Pending', 'At/over limit', 'Attendance']} numeric={[1, 2, 3, 4, 5, 6, 7]}
        rows={r.rows.map(x => [x.department, x.headcount, x.requests, x.approved, x.rejected, x.pending, x.repeatRequesters, x.attendanceRate === null ? '—' : `${x.attendanceRate}%`])} />
      <ChartCard title="Regularization requests" icon={FileSearch} subtitle={monthLabel(month)} table={{ head: ['Department', 'Requests'], rows: r.rows.map(x => [x.department, x.requests]), numeric: [1] }}>
        {r.rows.some(x => x.requests) ? <HBarChart data={r.rows.map(x => ({ label: x.department, value: x.requests }))} format={v => String(v)} /> : <Empty icon={FileSearch}>No requests this month.</Empty>}
      </ChartCard>
    </div>}
  </>;
}

function AlertsTab() {
  const alerts = useApi<Alerts>(`/api/attendance/alerts?month=${todayIST().slice(0, 7)}`);
  const a = alerts.data;
  if (!a) return <LoadState loading={alerts.loading} error={alerts.error} onRetry={alerts.reload} />;
  return <div className="two-grid even" style={{ marginTop: 0, padding: 14 }}>
    <section className="card"><CardHead title={`Regularization limit (${a.monthlyLimit} a month)`} icon={AlertTriangle} />
      {a.regularizationLimit.length ? <div className="list">{a.regularizationLimit.map(x => <div className="list-row" key={x.employee.id}><NameTag name={x.employee.name} sub={x.employee.code} /><span className="push"><Status tone={x.over ? 'bad' : 'warn'}>{`${x.count} requests${x.over ? ' · over limit' : ' · at limit'}`}</Status></span></div>)}</div> : <Empty icon={Check}>No one is at the limit this month.</Empty>}
    </section>
    <section className="card"><CardHead title="Outside-geofence check-ins" icon={MapPin} />
      {a.outsideGeofence.length ? <div className="list">{a.outsideGeofence.map(x => <div className="list-row" key={x.employee.id}><NameTag name={x.employee.name} sub={x.employee.code} /><span className="push"><Status tone="warn">{`${x.count} this month`}</Status></span></div>)}</div> : <Empty icon={Check}>All check-ins were inside an office geofence.</Empty>}
    </section>
  </div>;
}

function ImportTab() {
  const { toast } = useHrms();
  const [result, setResult] = useState<{ imported: number; skippedDuplicates: number; errorCount: number; errors: { line: number; message: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch('/api/attendance/import', { method: 'POST', body: new FormData(event.currentTarget), credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok) throw new ApiError(response.status, data?.error?.code ?? 'ERROR', data?.error?.message ?? 'Import failed.');
      setResult(data); toast(`Imported ${data.imported} punches.`);
    } catch (err) { toast(errorText(err)); } finally { setBusy(false); }
  }
  return <div className="card-body" style={{ display: 'grid', gap: 12 }}>
    <p className="note">Upload a CSV with <code>employee_code,date,clock_in,clock_out</code> (24-hour IST), e.g. <code>NV-017,2026-11-24,06:02,15:05</code>. Rows already imported are skipped. Live biometric sync arrives in Phase 4.</p>
    <form className="button-row" onSubmit={upload}><input type="file" name="file" accept=".csv,text/csv" required /><button className="button primary" disabled={busy}><Upload size={16} /> {busy ? 'Importing…' : 'Import'}</button></form>
    {result && <div><strong>{result.imported} imported · {result.skippedDuplicates} duplicates skipped · {result.errorCount} errors</strong>
      {result.errors.length > 0 && <DataTable head={['Line', 'Problem']} rows={result.errors.map(e => [e.line, e.message])} />}</div>}
  </div>;
}

function LocationsTab({ editable }: { editable: boolean }) {
  const { toast } = useHrms();
  const fences = useApi<{ data: Geofence[] }>('/api/geofences');
  const [editing, setEditing] = useState<Geofence | 'new' | null>(null);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { name: String(f.get('name')), latitude: Number(f.get('lat')), longitude: Number(f.get('lng')), radiusM: Number(f.get('radius')), isActive: f.get('active') === 'on' };
    setError('');
    try {
      if (editing === 'new') await api('/api/geofences', { body }); else await api(`/api/geofences/${editing!.id}`, { method: 'PATCH', body });
      toast('Location saved.'); setEditing(null); fences.reload();
    } catch (err) { setError(errorText(err)); }
  }
  const current = editing && editing !== 'new' ? editing : null;
  return <>
    {!fences.data ? <LoadState loading={fences.loading} error={fences.error} onRetry={fences.reload} /> :
      <DataTable head={['Office', 'Latitude', 'Longitude', 'Radius', 'Status', '']} numeric={[1, 2, 3]}
        rows={fences.data.data.map(g => [<strong key="n">{g.name}</strong>, g.latitude.toFixed(4), g.longitude.toFixed(4), `${g.radiusM} m`, <Status key="s" tone={g.isActive ? 'ok' : 'info'}>{g.isActive ? 'Active' : 'Inactive'}</Status>, editable ? <button key="e" className="button small ghost" onClick={() => setEditing(g)}>Edit</button> : null])} />}
    {editable && <div className="card-body"><button className="button small secondary" onClick={() => setEditing('new')}><Plus size={14} /> Add office</button></div>}
    {editing && <ModalBox title={current ? `Edit ${current.name}` : 'New office location'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label className="full">Name<input name="name" required defaultValue={current?.name} /></label>
        <label>Latitude<input name="lat" type="number" step="0.000001" required defaultValue={current?.latitude} /></label>
        <label>Longitude<input name="lng" type="number" step="0.000001" required defaultValue={current?.longitude} /></label>
        <label>Radius (metres)<input name="radius" type="number" min={25} max={5000} required defaultValue={current?.radiusM ?? 150} /></label>
        <label style={{ alignContent: 'end' }}><span className="switch"><input type="checkbox" name="active" defaultChecked={current?.isActive ?? true} /><i />Active</span></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button><button className="button primary">Save</button></div>
      </form>
    </ModalBox>}
  </>;
}

function LeaveTypesTab({ editable }: { editable: boolean }) {
  const { toast } = useHrms();
  const types = useApi<{ data: LeaveTypeDef[] }>('/api/leave/types');
  async function patch(t: LeaveTypeDef, body: Partial<LeaveTypeDef>) {
    try { await api(`/api/leave/types/${t.id}`, { method: 'PATCH', body }); toast(`${t.name} updated.`); types.reload(); } catch (err) { toast(errorText(err)); }
  }
  if (!types.data) return <LoadState loading={types.loading} error={types.error} onRetry={types.reload} />;
  return <DataTable head={['Leave type', 'Code', 'Annual quota', 'Carry forward', 'Status']}
    rows={types.data.data.map(t => [<span key="n" className="person"><i className="legend-dot" style={{ background: t.color }} /><strong>{t.name}</strong></span>, t.code,
      editable ? <input key="q" type="number" aria-label={`${t.name} annual quota`} min={0} max={365} step={0.5} defaultValue={t.annualQuota} style={{ width: 90 }} onBlur={e => Number(e.target.value) !== t.annualQuota && patch(t, { annualQuota: Number(e.target.value) })} /> : `${t.annualQuota} days`,
      t.carryForward ? 'Yes' : 'No',
      editable ? <label key="a" className="switch"><input type="checkbox" checked={t.isActive} onChange={e => patch(t, { isActive: e.target.checked })} /><i /><span className="sr-only">Active</span></label> : <Status key="s" tone={t.isActive ? 'ok' : 'info'}>{t.isActive ? 'Active' : 'Inactive'}</Status>])} />;
}

export function TimeReports() {
  const page = useCurrentPage();
  const { can } = useHrms();
  const editable = can('time', 'edit');
  const [tab, setTab] = useState<'day' | 'reg' | 'alerts' | 'import' | 'locations' | 'types'>('day');
  return <>
    <PageHeading page={page} />
    <section className="card">
      <Tabs label="Attendance reports" value={tab} onChange={setTab} tabs={[
        { id: 'day', label: 'Team attendance' }, { id: 'reg', label: 'Regularization by department' }, { id: 'alerts', label: 'Alerts' },
        ...(editable ? [{ id: 'import' as const, label: 'Import punches' }] : []), { id: 'locations', label: 'Office locations' }, { id: 'types', label: 'Leave types' },
      ]} />
      {tab === 'day' && <TeamDayTab />}
      {tab === 'reg' && <RegularizationTab />}
      {tab === 'alerts' && <AlertsTab />}
      {tab === 'import' && editable && <ImportTab />}
      {tab === 'locations' && <LocationsTab editable={editable} />}
      {tab === 'types' && <LeaveTypesTab editable={editable} />}
    </section>
  </>;
}
