'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AlertTriangle, Banknote, Check, Download, FileSignature, FileText, HandCoins, Landmark, Lock, Pencil, PieChart, Play, Plus, Receipt, RotateCcw, Send, ShieldCheck, Trash2, Undo2, Users, Wallet, X } from 'lucide-react';
import { PageHeading } from '@/components/layout/page-heading';
import { ApprovalTrail, statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { ReadOnlyNote } from '@/components/shared/masked';
import { PayslipSheet } from '@/components/shared/payslip-sheet';
import { NameTag } from '@/components/shared/person';
import { CardHead, DataTable, Empty, ModalBox, Progress, Stats, Status, Tabs } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, errorMessage } from '@/lib/api-client';
import { dateText, inr } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type {
  ClaimsResponse, CompensationEntry, CompensationRow, Filing, FinanceApproval, LinePreview, LoanSchedule, LoansResponse, PayrollRun, Register, RulesResponse,
  RunStatus, SettlementDetail, SettlementList, StatutoryRules, Structure, StructureComponent, StructurePreview,
} from '@/types/payroll';

/* ───────── Shared bits ───────── */
const Restricted = () => <span className="masked" title="Restricted for your role"><Lock size={13} />••••••</span>;
const Money = ({ value }: { value: number | null | undefined }) => (value === null || value === undefined ? <Restricted /> : <>{inr(value)}</>);
const monthLabel = (period: string) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${period}-01T00:00:00Z`));
const nextPeriod = (period: string) => { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };

function useAction() {
  const { toast } = useHrms();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<string | void>) {
    setBusy(true); setError('');
    try { const message = await fn(); if (message) toast(message); return true; } catch (err) { setError(errorMessage(err)); return false; } finally { setBusy(false); }
  }
  return { busy, error, setError, run };
}
const ErrorNote = ({ error }: { error: string }) => (error ? <p className="note warn" role="alert" style={{ margin: '0 0 12px' }}>{error}</p> : null);
const PlaceholderNote = () => <p className="note warn" style={{ marginBottom: 14 }}><AlertTriangle size={16} />Calculated with <strong>placeholder statutory rules</strong>. Confirm the client’s PF, ESI, PT and TDS rules on Statutory compliance before paying real salaries.</p>;

/** Approve / reject buttons for a claim or loan step the caller can decide (POST /api/approvals/{id}/decision). */
function DecisionButtons({ approval, onDone }: { approval: FinanceApproval | null; onDone: () => void }) {
  const { busy, error, run } = useAction();
  if (!approval?.canDecide) return null;
  const decide = (decision: 'approve' | 'reject') => {
    const remarks = decision === 'reject' ? window.prompt('Reason for rejecting (required):')?.trim() : undefined;
    if (decision === 'reject' && !remarks) return;
    void run(async () => { await api(`/api/approvals/${approval.requestId}/decision`, { body: { decision, remarks } }); onDone(); return decision === 'approve' ? 'Approved.' : 'Rejected.'; });
  };
  return <div className="button-row">
    <button className="button small danger" disabled={busy} onClick={() => decide('reject')}><X size={14} />Reject</button>
    <button className="button small primary" disabled={busy} onClick={() => decide('approve')}><Check size={14} />Approve</button>
    {error && <small className="muted" role="alert">{error}</small>}
  </div>;
}

/* ═════════════ Payroll run ═════════════ */
const STEP_LIST: { key: 'lock' | 'compute' | 'review' | 'approve' | 'disburse'; label: string; reached: RunStatus }[] = [
  { key: 'lock', label: 'Lock inputs', reached: 'LOCKED' }, { key: 'compute', label: 'Compute', reached: 'COMPUTED' }, { key: 'review', label: 'Review', reached: 'REVIEWED' },
  { key: 'approve', label: 'Approve', reached: 'APPROVED' }, { key: 'disburse', label: 'Disburse', reached: 'DISBURSED' },
];
const ORDER: RunStatus[] = ['DRAFT', 'LOCKED', 'COMPUTED', 'REVIEWED', 'APPROVED', 'DISBURSED'];
const NEXT: Partial<Record<RunStatus, { step: string; label: string; approve?: boolean; confirm?: string }>> = {
  DRAFT: { step: 'lock', label: 'Lock inputs', confirm: 'Lock attendance, leave, overtime, claims and loans for this month? Changes after this need an unlock.' },
  LOCKED: { step: 'compute', label: 'Compute payroll' },
  COMPUTED: { step: 'review', label: 'Mark reviewed' },
  REVIEWED: { step: 'approve', label: 'Approve payroll', approve: true, confirm: 'Approve this payroll? The bank file becomes available.' },
  APPROVED: { step: 'disburse', label: 'Mark disbursed', approve: true, confirm: 'Confirm the bank transfer is done? Claims are marked paid, loan EMIs recorded and filings created.' },
};

export function PayrollRun() {
  const page = useCurrentPage();
  const { can, sees } = useHrms();
  const runs = useApi<{ data: PayrollRun[] }>('/api/payroll/runs');
  const [selected, setSelected] = useState<string | null>(null);
  const run = runs.data?.data.find(r => r.id === selected) ?? runs.data?.data[0] ?? null;
  const register = useApi<Register>(run && ORDER.indexOf(run.status) >= 2 ? `/api/payroll/runs/${run.id}/register` : null);
  const [onlyVariances, setOnlyVariances] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const { busy, error, run: act } = useAction();
  const reload = () => { runs.reload(); register.reload(); };

  const latest = runs.data?.data[0];
  const nextToOpen = !latest ? new Date().toISOString().slice(0, 7) : latest.status === 'DISBURSED' ? nextPeriod(latest.period) : null;
  function openRun(period: string) {
    void act(async () => { const created = await api<PayrollRun>('/api/payroll/runs', { body: { period } }); setSelected(created.id); runs.reload(); return `${monthLabel(period)} run opened.`; });
  }
  function step(name: string, confirmText?: string) {
    if (!run || (confirmText && !window.confirm(confirmText))) return;
    void act(async () => { await api(`/api/payroll/runs/${run.id}/steps/${name}`, { method: 'POST' }); reload(); return `${monthLabel(run.period)}: ${name === 'unlock' ? 'unlocked' : `${name} done`}.`; });
  }
  function publish() {
    if (!run) return;
    void act(async () => { const r = await api<{ published: number }>(`/api/payroll/runs/${run.id}/payslips/publish`, { method: 'POST' }); reload(); return `${r.published} payslips published to Me.`; });
  }

  if (!runs.data) return <><PageHeading page={page} /><LoadState loading={runs.loading} error={runs.error} onRetry={runs.reload} /></>;
  const next = run ? NEXT[run.status] : undefined;
  const mayNext = next && can('payroll', next.approve ? 'approve' : 'edit');
  const reached = run ? ORDER.indexOf(run.status) : -1;
  const lines = (register.data?.data ?? []).filter(l => !onlyVariances || l.variances.length);
  const t = run?.totals;

  return <>
    <PageHeading page={page} kicker={run ? `${monthLabel(run.period)} · pay date ${dateText(run.payDate)}` : undefined} actions={<>
      {runs.data.data.length > 1 && <select aria-label="Payroll month" value={run?.id ?? ''} onChange={e => setSelected(e.target.value)}>{runs.data.data.map(r => <option key={r.id} value={r.id}>{monthLabel(r.period)}</option>)}</select>}
      {nextToOpen && can('payroll', 'create') && <button className="button secondary" disabled={busy} onClick={() => openRun(nextToOpen)}><Plus size={16} /> Open {monthLabel(nextToOpen)}</button>}
      {run && reached >= 2 && <a className="button secondary" href={`/api/payroll/runs/${run.id}/register?format=csv`}><Download size={16} /> Register</a>}
      {run && reached >= 4 && can('payroll', 'approve') && sees('bank') && sees('salary') && <a className="button secondary" href={`/api/payroll/runs/${run.id}/bank-file`}><Banknote size={16} /> Bank file</a>}
      {run?.status === 'DISBURSED' && can('payroll', 'approve') && <button className="button primary" disabled={busy} onClick={publish}><Send size={16} /> {run.publishedAt ? 'Re-publish payslips' : 'Publish payslips'}</button>}
      {mayNext && <button className="button primary" disabled={busy} onClick={() => step(next.step, next.confirm)}><Play size={16} /> {next.label}</button>}
    </>} />
    <ReadOnlyNote module="payroll" />
    <ErrorNote error={error} />
    {!run ? <section className="card"><div className="card-body"><Empty icon={Wallet}>No payroll runs yet. {can('payroll', 'create') ? 'Open the first run above.' : ''}</Empty></div></section> : <>
      {run.frozen?.placeholderRules && <PlaceholderNote />}
      <section className="card">
        <div className="steps">{STEP_LIST.map((s, i) => <div key={s.key} className={'step ' + (reached >= i + 1 ? 'done' : reached === i ? 'current' : '')}><b>Step {i + 1}</b><strong>{s.label}</strong>
          {run.history.filter(h => h.step === s.key).slice(-1).map(h => <small key={h.at} className="muted">{h.by} · {dateText(h.at.slice(0, 10), { day: 'numeric', month: 'short' })}</small>)}</div>)}</div>
        <div className="card-body button-row" style={{ paddingTop: 0 }}>
          <Status>{run.publishedAt ? 'Payslips published' : statusLabel(run.status)}</Status>
          {run.frozen && <span className="muted small">Inputs frozen {new Date(run.frozen.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })} for {run.frozen.employees} employees.</span>}
          {['COMPUTED', 'REVIEWED'].includes(run.status) && can('payroll', 'edit') && <button className="button small secondary" disabled={busy} onClick={() => step('compute')}><RotateCcw size={14} /> Recompute</button>}
          {['LOCKED', 'COMPUTED', 'REVIEWED'].includes(run.status) && can('payroll', 'edit') && <button className="button small ghost" disabled={busy} onClick={() => step('unlock', 'Unlock inputs? The computed register is discarded.')}><Undo2 size={14} /> Unlock</button>}
        </div>
      </section>
      <div className="mt" />
      <Stats items={[
        { label: 'Employees', value: t?.employees ?? run.frozen?.employees ?? '—', icon: Users },
        { label: 'Gross pay', value: t ? <Money value={t.gross} /> : '—' },
        { label: 'Deductions', value: t ? (t.contributions === null ? <Restricted /> : inr((t.contributions ?? 0) + (t.deductions ?? 0))) : '—' },
        { label: 'Net payout', value: t ? <Money value={t.net} /> : '—', hint: t?.employerCost ? `Employer cost ${inr(t.employerCost)}` : undefined },
      ]} />
      {reached < 2 ? <section className="card"><div className="card-body"><Empty icon={Banknote}>{run.status === 'DRAFT' ? 'Lock the inputs to freeze attendance, leave, overtime, approved claims and loan EMIs for the month.' : 'Inputs are locked. Compute the payroll to build the register.'}</Empty></div></section>
        : <section className="card">
          <CardHead title="Payroll register" icon={Banknote} subtitle={sees('salary') ? 'Select a row to preview the payslip' : undefined}
            action={<label className="radio-row"><input type="checkbox" className="check" checked={onlyVariances} onChange={e => setOnlyVariances(e.target.checked)} /> Only variances ({t?.variances ?? 0})</label>} />
          {!register.data ? <LoadState loading={register.loading} error={register.error} onRetry={register.reload} />
            : <DataTable head={['Employee', 'Department', 'Days paid', 'Gross', 'Deductions', 'Net pay', 'Variances']} numeric={[2, 3, 4, 5]} onRow={sees('salary') ? i => setPreview(lines[i].employee.id) : undefined}
              rows={lines.map(l => [<NameTag key="p" name={l.employee.name} sub={`${l.employee.code} · ${l.employee.designation}`} />, l.employee.department,
                `${(l.workingDays - l.unpaidDays).toLocaleString('en-IN')} / ${l.workingDays}`, <Money key="g" value={l.gross} />,
                l.contributions === null ? <Restricted key="d" /> : inr((l.contributions ?? 0) + (l.deductions ?? 0)), <strong key="n"><Money value={l.net} /></strong>,
                l.variances.length ? <span key="v" className="chips">{l.variances.map(v => <span key={v.label} className="chip"><AlertTriangle size={12} />{v.label}</span>)}</span> : <span key="v" className="muted">—</span>])}
              empty={onlyVariances ? 'No variances this month.' : 'No employees in this run.'} />}
        </section>}
    </>}
    {preview && run && <PayslipPreview runId={run.id} employeeId={preview} close={() => setPreview(null)} />}
  </>;
}

function PayslipPreview({ runId, employeeId, close }: { runId: string; employeeId: string; close: () => void }) {
  const line = useApi<LinePreview>(`/api/payroll/runs/${runId}/lines/${employeeId}`);
  return <ModalBox title="Payslip preview" wide close={close}>
    {line.data ? <>
      {line.data.variances.length > 0 && <p className="note" style={{ marginBottom: 10 }}><AlertTriangle size={16} />{line.data.variances.map(v => v.label).join(' · ')}</p>}
      <PayslipSheet doc={line.data.document} provisional={!line.data.published} />
    </> : <LoadState loading={line.loading} error={line.error} onRetry={line.reload} />}
  </ModalBox>;
}

/* ═════════════ Salary structures and compensation ═════════════ */
const CALC_LABEL: Record<StructureComponent['calc']['kind'], string> = { PERCENT_OF_CTC: '% of CTC', PERCENT_OF_BASIC: '% of Basic', FIXED_ANNUAL: 'Fixed ₹ / year', BALANCE: 'Balancing figure' };
const calcText = (c: StructureComponent['calc']) => (c.kind === 'PERCENT_OF_CTC' ? `${c.percent}% of CTC` : c.kind === 'PERCENT_OF_BASIC' ? `${c.percent}% of Basic` : c.kind === 'FIXED_ANNUAL' ? `${inr(c.amount)} a year` : 'Balancing figure (the rest of CTC)');

export function SalaryStructures() {
  const page = useCurrentPage();
  const { can } = useHrms();
  const [tab, setTab] = useState<'structures' | 'compensation'>('structures');
  const structures = useApi<{ data: Structure[] }>('/api/salary-structures');
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState<Structure | 'new' | null>(null);
  const list = structures.data?.data ?? [];
  const current = list[Math.min(index, list.length - 1)];

  return <>
    <PageHeading page={page} actions={tab === 'structures' && can('payroll', 'edit') && <button className="button primary" onClick={() => setEditing('new')}><Plus size={16} /> New structure</button>} />
    <Tabs label="Salary" value={tab} onChange={setTab} tabs={[{ id: 'structures', label: 'Structures' }, { id: 'compensation', label: 'Employee compensation' }]} />
    {tab === 'structures' ? <div className="split-grid" style={{ marginTop: 12 }}>
      <section className="card">
        {!structures.data ? <LoadState loading={structures.loading} error={structures.error} onRetry={structures.reload} /> : !current ? <div className="card-body"><Empty icon={PieChart}>No salary structures yet.</Empty></div> : <>
          <Tabs label="Structures" value={String(list.indexOf(current))} onChange={v => setIndex(Number(v))} tabs={list.map((s, i) => ({ id: String(i), label: s.name, count: s.employees }))} />
          <div className="card-body button-row" style={{ paddingTop: 8 }}>
            <span className="muted small">Grades {current.grades.join(', ') || '—'}{current.department ? ` · ${current.department} department` : ''} · {current.employees} {current.employees === 1 ? 'person' : 'people'}</span>
            {can('payroll', 'edit') && <button className="button small secondary push" onClick={() => setEditing(current)}><Pencil size={14} /> Edit</button>}
          </div>
          <DataTable head={['Code', 'Component', 'Calculation', 'Taxable']} rows={[
            ...current.components.map(c => [<code key="c">{c.code}</code>, <strong key="n">{c.name}</strong>, calcText(c.calc), c.taxable ? 'Yes' : 'No']),
            [<code key="c">PF_ER</code>, <strong key="n">Employer PF</strong>, 'Per statutory rules, inside CTC', '—'],
          ]} />
        </>}
      </section>
      <CtcCalculator structures={list} />
    </div> : <CompensationTab structures={list} />}
    {editing && <ModalBox title={editing === 'new' ? 'New salary structure' : `Edit ${editing.name}`} wide close={() => setEditing(null)}>
      <StructureEditor structure={editing === 'new' ? null : editing} onDone={saved => { setEditing(null); if (saved) structures.reload(); }} />
    </ModalBox>}
  </>;
}

function StructureEditor({ structure, onDone }: { structure: Structure | null; onDone: (saved: boolean) => void }) {
  const { busy, error, run } = useAction();
  const [rows, setRows] = useState<StructureComponent[]>(structure?.components ?? [
    { code: 'BASIC', name: 'Basic', calc: { kind: 'PERCENT_OF_CTC', percent: 40 }, taxable: true },
    { code: 'HRA', name: 'House rent allowance', calc: { kind: 'PERCENT_OF_BASIC', percent: 50 }, taxable: true },
    { code: 'SPECIAL', name: 'Special allowance', calc: { kind: 'BALANCE' }, taxable: true },
  ]);
  const update = (i: number, patch: Partial<StructureComponent>) => setRows(r => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setKind = (i: number, kind: StructureComponent['calc']['kind']) => update(i, { calc: kind === 'BALANCE' ? { kind } : kind === 'FIXED_ANNUAL' ? { kind, amount: 0 } : { kind, percent: 0 } });
  const setValue = (i: number, value: number) => { const c = rows[i].calc; update(i, { calc: c.kind === 'FIXED_ANNUAL' ? { kind: c.kind, amount: value } : c.kind === 'BALANCE' ? c : { kind: c.kind, percent: value } }); };
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { name: String(f.get('name')), grades: String(f.get('grades')).split(',').map(s => s.trim()).filter(Boolean), department: String(f.get('department') || '') || null, components: rows, isActive: f.get('active') === 'on' };
    void run(async () => {
      if (structure) await api(`/api/salary-structures/${structure.id}`, { method: 'PATCH', body }); else await api('/api/salary-structures', { body });
      onDone(true); return `${body.name} saved.`;
    });
  }
  return <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
    <div className="form-grid three">
      <label>Name<input name="name" required minLength={3} maxLength={80} defaultValue={structure?.name ?? ''} /></label>
      <label>Grades <span className="muted small">(comma separated)</span><input name="grades" defaultValue={structure?.grades.join(', ') ?? ''} placeholder="L3, L4" /></label>
      <label>Department <span className="muted small">(optional)</span><input name="department" defaultValue={structure?.department ?? ''} /></label>
    </div>
    <div className="table-scroll"><table>
      <thead><tr><th>Code</th><th>Component</th><th>Calculation</th><th className="num">Value</th><th>Taxable</th><th /></tr></thead>
      <tbody>{rows.map((c, i) => <tr key={i}>
        <td><input aria-label="Code" value={c.code} onChange={e => update(i, { code: e.target.value.toUpperCase() })} style={{ width: 110 }} /></td>
        <td><input aria-label="Component name" value={c.name} onChange={e => update(i, { name: e.target.value })} /></td>
        <td><select aria-label="Calculation" value={c.calc.kind} onChange={e => setKind(i, e.target.value as StructureComponent['calc']['kind'])}>{Object.entries(CALC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
        <td className="num">{c.calc.kind === 'BALANCE' ? <span className="muted">—</span> : <input aria-label="Value" type="number" min={0} step="any" value={c.calc.kind === 'FIXED_ANNUAL' ? c.calc.amount : c.calc.percent} onChange={e => setValue(i, Number(e.target.value))} style={{ width: 110 }} />}</td>
        <td><input aria-label="Taxable" type="checkbox" className="check" checked={c.taxable} onChange={e => update(i, { taxable: e.target.checked })} /></td>
        <td><button type="button" className="button small ghost" aria-label={`Remove ${c.name}`} onClick={() => setRows(r => r.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
      </tr>)}</tbody>
    </table></div>
    <div className="button-row">
      <button type="button" className="button small secondary" onClick={() => setRows(r => [...r, { code: `COMP${r.length + 1}`, name: 'New component', calc: { kind: 'FIXED_ANNUAL', amount: 0 }, taxable: true }])}><Plus size={14} /> Add component</button>
      <label className="radio-row push"><input name="active" type="checkbox" className="check" defaultChecked={structure?.isActive ?? true} /> Active</label>
    </div>
    <p className="muted small">Exactly one BASIC component (a % of CTC or fixed) and one balancing component. Employer PF, and ESI where it applies, come out of CTC under the statutory rules. Saving is refused if anyone already on the structure couldn’t be paid by it.</p>
    <ErrorNote error={error} />
    <div className="form-actions"><button type="button" className="button secondary" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save structure'}</button></div>
  </form>;
}

function CtcCalculator({ structures }: { structures: Structure[] }) {
  const [structureId, setStructureId] = useState('');
  const [ctc, setCtc] = useState(1800000);
  const [location, setLocation] = useState('Bengaluru');
  const [result, setResult] = useState<StructurePreview | null>(null);
  const [error, setError] = useState('');
  const locations = useApi<{ locations: string[] }>('/api/holidays');
  const id = structureId || structures[0]?.id || '';
  useEffect(() => {
    if (!id || !(ctc > 0)) return;
    let alive = true;
    const t = setTimeout(() => {
      api<StructurePreview>('/api/salary-structures/preview', { body: { structureId: id, annualCtc: ctc, location } })
        .then(r => { if (alive) { setResult(r); setError(''); } }).catch(err => { if (alive) { setResult(null); setError(errorMessage(err)); } });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [id, ctc, location]);
  return <section className="card"><CardHead title="CTC breakup calculator" icon={PieChart} />
    <div className="card-body" style={{ display: 'grid', gap: 12 }}>
      <div className="form-grid">
        <label>Structure<select value={id} onChange={e => setStructureId(e.target.value)}>{structures.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Location<select value={location} onChange={e => setLocation(e.target.value)}>{(locations.data?.locations ?? ['Bengaluru']).map(l => <option key={l}>{l}</option>)}</select></label>
        <label className="full">Annual CTC<input type="number" min={100000} step={50000} value={ctc} onChange={e => setCtc(Number(e.target.value) || 0)} /></label>
      </div>
      <ErrorNote error={error} />
      {result && <div>
        {result.earnings.map(e => <div className="payslip-line" key={e.code}><span>{e.name} / month</span><span>{inr(e.monthly)}</span></div>)}
        {result.employer.map(e => <div className="payslip-line" key={e.code}><span>{e.name} / month</span><span>{inr(e.monthly)}</span></div>)}
        <div className="payslip-line total"><span>Monthly CTC</span><span>{inr(result.monthlyCtc)}</span></div>
        {result.deductions.map(d => <div className="payslip-line" key={d.label}><span className="muted">− {d.label}</span><span className="muted">{inr(d.amount)}</span></div>)}
        <div className="payslip-line total"><span>Estimated take-home</span><strong>{inr(result.net)}</strong></div>
      </div>}
      <p className="muted small">{result?.placeholder ? 'Uses the placeholder statutory rules. ' : ''}TDS is a projection on this month’s pay under the new regime; declarations and proofs aren’t considered yet.</p>
    </div>
  </section>;
}

function CompensationTab({ structures }: { structures: Structure[] }) {
  const { can, sees } = useHrms();
  const list = useApi<{ data: CompensationRow[] }>('/api/payroll/compensation');
  const [open, setOpen] = useState<CompensationRow | null>(null);
  return <section className="card" style={{ marginTop: 12 }}><CardHead title="Employee compensation" icon={Wallet} subtitle="Current structure and CTC; revisions keep history" />
    {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} />
      : <DataTable head={['Employee', 'Grade', 'Structure', 'Annual CTC', 'Effective from', '']} numeric={[3]}
        rows={list.data.data.map(r => [<NameTag key="p" name={r.name} sub={`${r.code} · ${r.designation}`} />, r.grade, r.structure ?? <span key="s" className="muted">Not set</span>, <Money key="c" value={r.annualCtc} />,
          r.effectiveFrom ? dateText(r.effectiveFrom) : '—', <button key="b" className="button small secondary" onClick={() => setOpen(r)}>{can('payroll', 'edit') && sees('salary') ? 'Revise' : 'History'}</button>])} />}
    {open && <ModalBox title={`${open.name} · compensation`} close={() => setOpen(null)}><CompensationDialog row={open} structures={structures} onSaved={list.reload} /></ModalBox>}
  </section>;
}

function CompensationDialog({ row, structures, onSaved }: { row: CompensationRow; structures: Structure[]; onSaved: () => void }) {
  const { can, sees } = useHrms();
  const history = useApi<{ data: CompensationEntry[] }>(`/api/employees/${row.id}/compensation`);
  const { busy, error, run } = useAction();
  const editable = can('payroll', 'edit') && sees('salary');
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { annualCtc: Number(f.get('ctc')), structureId: String(f.get('structure')), effectiveFrom: String(f.get('from')), reason: String(f.get('reason')) };
    void run(async () => { await api(`/api/employees/${row.id}/compensation`, { method: 'PUT', body }); history.reload(); onSaved(); event.currentTarget?.reset(); return 'Compensation revised.'; });
  }
  const current = structures.find(s => s.name === row.structure);
  return <div style={{ display: 'grid', gap: 14 }}>
    {editable && <form className="form-grid" onSubmit={save}>
      <label>Structure<select name="structure" defaultValue={current?.id}>{structures.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Annual CTC<input name="ctc" type="number" min={1} step={1000} required defaultValue={row.annualCtc ?? ''} /></label>
      <label>Effective from<input name="from" type="date" required /></label>
      <label>Reason<input name="reason" required minLength={3} maxLength={300} placeholder="Annual revision 2027" /></label>
      <div className="full"><ErrorNote error={error} /></div>
      <div className="form-actions full"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save revision'}</button></div>
    </form>}
    <div><div className="section-title" style={{ marginTop: 0 }}>History</div>
      {history.data ? <DataTable head={['Effective', 'Structure', 'Annual CTC', 'Reason', 'By']} numeric={[2]} rows={history.data.data.map(h => [dateText(h.effectiveFrom), h.structure.name, <Money key="c" value={h.annualCtc} />, h.reason, h.createdBy ?? '—'])} />
        : <LoadState loading={history.loading} error={history.error} onRetry={history.reload} />}
    </div>
  </div>;
}

/* ═════════════ Statutory compliance ═════════════ */
export function Statutory() {
  const page = useCurrentPage();
  const { can, sees } = useHrms();
  const config = useApi<RulesResponse>('/api/statutory/config');
  const filings = useApi<{ data: Filing[] }>('/api/statutory/filings');
  const [editing, setEditing] = useState(false);
  const [filing, setFiling] = useState<Filing | null>(null);
  const r = config.data?.rules;
  const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
  const cards: { code: string; text: ReactNode }[] = r ? [
    { code: 'PF', text: `${pct(r.pf.employeeRate)} employee + ${pct(r.pf.employerRate)} employer of Basic${r.pf.capAtCeiling ? `, wage ceiling ${inr(r.pf.wageCeiling)}` : ''}` },
    { code: 'ESI', text: `${pct(r.esi.employeeRate)} employee + ${pct(r.esi.employerRate)} employer, gross up to ${inr(r.esi.grossCeiling)}` },
    { code: 'TDS', text: `New regime, standard deduction ${inr(r.tds.standardDeduction)}, no tax up to ${inr(r.tds.rebateUpTo)} taxable, cess ${pct(r.tds.cessRate)}` },
    { code: 'PT', text: Object.entries(r.pt.states).map(([s, v]) => `${s}: up to ${inr(Math.max(...v.slabs.map(x => x.amount)))}`).join(' · ') },
    { code: 'Gratuity', text: `${r.gratuity.daysPerYear}/${r.gratuity.divisor} × last Basic × years, after ${r.gratuity.minYears} years, cap ${inr(r.gratuity.cap)}` },
    { code: 'Overtime', text: `${r.overtime.multiplier}× hourly Basic (${r.overtime.daysPerMonth} days × ${r.overtime.hoursPerDay} h)` },
    { code: 'LOP', text: `Day rate = monthly pay ÷ ${r.lop.divisor === 'WORKING_DAYS' ? 'working days' : r.lop.divisor === 'CALENDAR_DAYS' ? 'calendar days' : '30'}` },
    { code: 'Encashment', text: `${r.leaveEncashment.leaveCode} up to ${r.leaveEncashment.maxDays} days at Basic ÷ ${r.leaveEncashment.divisor}` },
  ] : [];
  return <>
    <PageHeading page={page} actions={r && can('payroll', 'edit') && <button className="button secondary" onClick={() => setEditing(true)}><Pencil size={16} /> Edit rules</button>} />
    {!config.data ? <LoadState loading={config.loading} error={config.error} onRetry={config.reload} /> : <>
      {r?.placeholder && <PlaceholderNote />}
      <div className="four-grid" style={{ marginTop: 0, marginBottom: 15 }}>{cards.map(c => <section className="card" key={c.code}><div className="card-body"><span className="chip">{c.code}</span><p className="small" style={{ marginTop: 8, lineHeight: 1.45 }}>{c.text}</p></div></section>)}</div>
      <p className="muted small" style={{ marginBottom: 15 }}>In force from {config.data.effectiveFrom ? dateText(config.data.effectiveFrom) : 'the built-in defaults'} · {config.data.versions.length} saved version{config.data.versions.length === 1 ? '' : 's'}. Runs keep the rules frozen when their inputs were locked.</p>
    </>}
    <section className="card">
      <CardHead title="Filing calendar" icon={Landmark} />
      {!filings.data ? <LoadState loading={filings.loading} error={filings.error} onRetry={filings.reload} />
        : <DataTable head={['Filing', 'Period', 'Due', 'Amount', 'Status', '']} numeric={[3]} empty="Filings appear here when a payroll run is disbursed."
          rows={filings.data.data.map(f => [<span key="n" className="person"><span className="chip">{f.code}</span><strong>{f.name}</strong></span>, monthLabel(f.period), dateText(f.dueDate), inr(f.amount),
            <span key="s"><Status tone={f.status === 'FILED' ? 'ok' : f.status === 'OVERDUE' ? 'bad' : 'warn'}>{f.status === 'FILED' ? 'Filed' : f.status === 'OVERDUE' ? 'Overdue' : 'Ready'}</Status>{f.challanRef && <small className="muted" style={{ display: 'block' }}>{f.challanRef}{f.filedOn ? ` · ${dateText(f.filedOn)}` : ''}</small>}</span>,
            <div key="b" className="button-row">{f.hasFile && sees('salary') && <a className="button small ghost" href={`/api/statutory/filings/${f.id}/file`} aria-label={`Download ${f.name} file`}><Download size={14} /></a>}
              {f.status !== 'FILED' && can('payroll', 'approve') && <button className="button small primary" onClick={() => setFiling(f)}>Mark filed</button>}</div>])} />}
    </section>
    <p className="note mt"><ShieldCheck size={16} />Rules are configuration: the client supplies the rates and slabs that apply to them. One external filing integration is in scope for a later phase.</p>
    {editing && r && config.data && <ModalBox title="Edit statutory rules" wide close={() => setEditing(false)}><RulesEditor rules={r} onDone={saved => { setEditing(false); if (saved) config.reload(); }} /></ModalBox>}
    {filing && <ModalBox title={`Mark ${filing.name} as filed`} close={() => setFiling(null)}><MarkFiledForm filing={filing} onDone={saved => { setFiling(null); if (saved) filings.reload(); }} /></ModalBox>}
  </>;
}

function RulesEditor({ rules, onDone }: { rules: StatutoryRules; onDone: (saved: boolean) => void }) {
  const { busy, error, setError, run } = useAction();
  const thisMonth = new Date().toISOString().slice(0, 7);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const n = (k: string) => Number(f.get(k));
    let pt: StatutoryRules['pt'];
    let slabs: StatutoryRules['tds']['slabs'];
    try { pt = JSON.parse(String(f.get('pt'))); slabs = JSON.parse(String(f.get('tdsSlabs'))); } catch { setError('Professional tax and TDS slabs must be valid JSON.'); return; }
    const next: StatutoryRules = {
      placeholder: f.get('placeholder') === 'on',
      pf: { employeeRate: n('pfEe') / 100, employerRate: n('pfEr') / 100, wageCeiling: n('pfCeiling'), capAtCeiling: f.get('pfCap') === 'on' },
      esi: { employeeRate: n('esiEe') / 100, employerRate: n('esiEr') / 100, grossCeiling: n('esiCeiling') },
      pt, tds: { regime: 'NEW', standardDeduction: n('tdsStd'), slabs, rebateUpTo: n('tdsRebate'), cessRate: n('tdsCess') / 100 },
      gratuity: { daysPerYear: n('gDays'), divisor: n('gDivisor'), minYears: n('gYears'), cap: n('gCap') },
      overtime: { multiplier: n('otMult'), hoursPerDay: n('otHours'), daysPerMonth: n('otDays') },
      lop: { divisor: String(f.get('lop')) as StatutoryRules['lop']['divisor'] },
      leaveEncashment: { leaveCode: String(f.get('encCode')), divisor: n('encDivisor'), maxDays: n('encMax') },
    };
    void run(async () => { await api('/api/statutory/config', { method: 'PUT', body: { effectiveFrom: `${String(f.get('from'))}-01`, note: String(f.get('note')), rules: next } }); onDone(true); return 'Statutory rules saved as a new version.'; });
  }
  const num = (name: string, label: string, value: number, step = 'any') => <label>{label}<input name={name} type="number" step={step} min={0} required defaultValue={value} /></label>;
  return <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
    <div className="form-grid three">
      <label>Effective from (month)<input name="from" type="month" min={thisMonth} required defaultValue={thisMonth} /></label>
      <label style={{ gridColumn: 'span 2' }}>Note<input name="note" required minLength={3} maxLength={300} placeholder="Client rules confirmed by Finance, Dec 2026" /></label>
    </div>
    <div className="section-title">Provident fund and ESI</div>
    <div className="form-grid three">
      {num('pfEe', 'PF employee %', rules.pf.employeeRate * 100)}{num('pfEr', 'PF employer %', rules.pf.employerRate * 100)}{num('pfCeiling', 'PF wage ceiling ₹', rules.pf.wageCeiling)}
      <label className="radio-row"><input name="pfCap" type="checkbox" className="check" defaultChecked={rules.pf.capAtCeiling} /> Cap PF at the ceiling</label>
      {num('esiEe', 'ESI employee %', rules.esi.employeeRate * 100)}{num('esiEr', 'ESI employer %', rules.esi.employerRate * 100)}{num('esiCeiling', 'ESI gross ceiling ₹', rules.esi.grossCeiling)}
    </div>
    <div className="section-title">Income tax (new regime)</div>
    <div className="form-grid three">{num('tdsStd', 'Standard deduction ₹', rules.tds.standardDeduction)}{num('tdsRebate', 'No tax up to (taxable) ₹', rules.tds.rebateUpTo)}{num('tdsCess', 'Cess %', rules.tds.cessRate * 100)}</div>
    <label>TDS slabs (JSON: upTo in ₹, null for the top slab; rate as a fraction)<textarea name="tdsSlabs" rows={3} defaultValue={JSON.stringify(rules.tds.slabs)} style={{ fontFamily: 'monospace', fontSize: 12 }} /></label>
    <label>Professional tax (JSON: location → state, and monthly slabs per state)<textarea name="pt" rows={6} defaultValue={JSON.stringify(rules.pt, null, 1)} style={{ fontFamily: 'monospace', fontSize: 12 }} /></label>
    <div className="section-title">Gratuity, overtime, loss of pay and encashment</div>
    <div className="form-grid three">
      {num('gDays', 'Gratuity days per year', rules.gratuity.daysPerYear)}{num('gDivisor', 'Gratuity divisor', rules.gratuity.divisor)}{num('gYears', 'Minimum years', rules.gratuity.minYears)}{num('gCap', 'Gratuity cap ₹', rules.gratuity.cap)}
      {num('otMult', 'Overtime multiplier', rules.overtime.multiplier)}{num('otDays', 'Overtime days / month', rules.overtime.daysPerMonth)}{num('otHours', 'Overtime hours / day', rules.overtime.hoursPerDay)}
      <label>Day rate divisor<select name="lop" defaultValue={rules.lop.divisor}><option value="WORKING_DAYS">Working days in the month</option><option value="CALENDAR_DAYS">Calendar days</option><option value="FIXED_30">Fixed 30 days</option></select></label>
      <label>Encashed leave code<input name="encCode" required maxLength={10} defaultValue={rules.leaveEncashment.leaveCode} /></label>{num('encDivisor', 'Encashment divisor', rules.leaveEncashment.divisor)}{num('encMax', 'Encashment max days', rules.leaveEncashment.maxDays)}
    </div>
    <label className="radio-row"><input name="placeholder" type="checkbox" className="check" defaultChecked={rules.placeholder} /> These are still placeholder rules (shows a warning on runs and payslip previews)</label>
    <ErrorNote error={error} />
    <div className="form-actions"><button type="button" className="button secondary" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save new version'}</button></div>
  </form>;
}

function MarkFiledForm({ filing, onDone }: { filing: Filing; onDone: (saved: boolean) => void }) {
  const { busy, error, run } = useAction();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    void run(async () => { await api(`/api/statutory/filings/${filing.id}/mark-filed`, { body: { challanRef: String(f.get('ref')), filedOn: String(f.get('on')) } }); onDone(true); return `${filing.name} marked as filed.`; });
  }
  return <form className="form-grid" onSubmit={save}>
    <label>Challan / acknowledgement reference<input name="ref" required minLength={3} maxLength={60} /></label>
    <label>Filed on<input name="on" type="date" required max={new Date().toISOString().slice(0, 10)} /></label>
    <p className="muted small full">{monthLabel(filing.period)} · {inr(filing.amount)} · due {dateText(filing.dueDate)}</p>
    <div className="full"><ErrorNote error={error} /></div>
    <div className="form-actions full"><button type="button" className="button secondary" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>Mark filed</button></div>
  </form>;
}

/* ═════════════ Reimbursements ═════════════ */
const CATEGORY: Record<string, string> = { TRAVEL: 'Travel', INTERNET: 'Internet', MEALS: 'Meals', LEARNING: 'Learning', EQUIPMENT: 'Equipment', OTHER: 'Other' };

export function Claims() {
  const page = useCurrentPage();
  const [tab, setTab] = useState<'queue' | 'all'>('queue');
  const claims = useApi<ClaimsResponse>(`/api/claims?stage=${tab}`);
  const t = claims.data?.totals;
  return <>
    <PageHeading page={page} />
    <Stats items={[
      { label: 'In approval', value: t?.inApproval ?? '—', icon: Receipt }, { label: 'Amount in approval', value: t ? inr(t.pendingAmount) : '—' },
      { label: 'Approved, next payroll', value: t ? inr(t.awaitingPayroll) : '—' }, { label: 'Paid this month', value: t ? inr(t.paidThisMonth) : '—' },
    ]} />
    <section className="card">
      <Tabs label="Claims" value={tab} onChange={setTab} tabs={[{ id: 'queue', label: 'Open', count: t ? t.inApproval : undefined }, { id: 'all', label: 'All claims' }]} />
      {!claims.data ? <LoadState loading={claims.loading} error={claims.error} onRetry={claims.reload} />
        : <DataTable head={['Claim', 'Employee', 'Category', 'Date', 'Amount', 'Stage', '']} numeric={[4]} empty="No claims here."
          rows={claims.data.data.map(c => [<span key="i"><strong>{c.reference}</strong>{c.receipt && <a className="text-button" style={{ display: 'flex' }} href={`/api/files/${c.receipt.id}`}><FileText size={13} /> Receipt</a>}</span>,
            <NameTag key="p" name={c.employee.name} sub={c.note} />, CATEGORY[c.category] ?? c.category, dateText(c.expenseDate), inr(c.amount),
            <div key="s" style={{ display: 'grid', gap: 5 }}><Status>{c.status === 'APPROVED' ? 'Approved · next payroll' : c.status === 'PAID' ? `Paid${c.paidInPeriod ? ` · ${monthLabel(c.paidInPeriod)}` : ''}` : statusLabel(c.status)}</Status>{c.approval && <ApprovalTrail steps={c.approval.steps} />}</div>,
            <DecisionButtons key="b" approval={c.approval} onDone={claims.reload} />])} />}
    </section>
    <p className="note mt"><Receipt size={16} />Approved claims are paid with the next payroll run as non-taxable reimbursements, and marked paid when that run is disbursed.</p>
  </>;
}

/* ═════════════ Loans & advances ═════════════ */
const LOAN_TYPE: Record<string, string> = { SALARY_ADVANCE: 'Salary advance', PERSONAL_LOAN: 'Personal loan', RELOCATION_ADVANCE: 'Relocation advance' };

export function Loans() {
  const page = useCurrentPage();
  const loans = useApi<LoansResponse>('/api/loans');
  const [schedule, setSchedule] = useState<string | null>(null);
  const t = loans.data?.totals;
  const rows = loans.data?.data ?? [];
  return <>
    <PageHeading page={page} />
    <Stats items={[{ label: 'Active loans', value: t?.active ?? '—', icon: HandCoins }, { label: 'Outstanding', value: t ? inr(t.outstanding) : '—' }, { label: 'Requests in approval', value: t?.requests ?? '—' }]} />
    <section className="card"><CardHead title="Loans & advances" icon={HandCoins} subtitle="Select a row for the repayment schedule" />
      {!loans.data ? <LoadState loading={loans.loading} error={loans.error} onRetry={loans.reload} />
        : <DataTable head={['Reference', 'Employee', 'Type', 'Amount', 'EMI', 'Repayment', 'Status', '']} numeric={[3, 4]} onRow={i => setSchedule(rows[i].id)}
          rows={rows.map(l => [<strong key="r">{l.reference}</strong>, <NameTag key="p" name={l.employee.name} sub={l.reason || undefined} />, LOAN_TYPE[l.type] ?? l.type, inr(l.amount), l.emi ? inr(l.emi) : '—',
            <span key="g" style={{ minWidth: 150, display: 'block' }}><Progress value={l.amount ? (l.repaid / l.amount) * 100 : 0} tone={l.status === 'CLOSED' ? 'ok' : undefined} label="Repaid" /><small className="muted">{l.instalmentsPaid}/{l.tenureMonths} instalments · {inr(l.outstanding)} due</small></span>,
            <div key="s" style={{ display: 'grid', gap: 5 }}><Status>{statusLabel(l.status)}</Status>{l.status === 'REQUESTED' && l.approval && <ApprovalTrail steps={l.approval.steps} />}</div>,
            <span key="b" onClick={e => e.stopPropagation()}><DecisionButtons approval={l.approval} onDone={loans.reload} /></span>])} />}
    </section>
    <p className="note mt"><HandCoins size={16} />Approval sets the EMI (amount ÷ tenure). Each disbursed payroll run recovers one instalment and closes the loan when it’s repaid.</p>
    {schedule && <ModalBox title="Repayment schedule" close={() => setSchedule(null)}><ScheduleView id={schedule} /></ModalBox>}
  </>;
}

function ScheduleView({ id }: { id: string }) {
  const s = useApi<LoanSchedule>(`/api/loans/${id}/schedule`);
  if (!s.data) return <LoadState loading={s.loading} error={s.error} onRetry={s.reload} />;
  return <div style={{ display: 'grid', gap: 10 }}>
    <p className="muted small">{s.data.reference} · {s.data.employee.name} · {inr(s.data.amount)}{s.data.emi ? ` · EMI ${inr(s.data.emi)}` : ''}{s.data.earlierInstalments ? ` · ${s.data.earlierInstalments} instalments recovered before payroll moved to this system` : ''}</p>
    <DataTable head={['Month', 'Amount', 'Status']} numeric={[1]} empty="No instalments scheduled." rows={s.data.instalments.map(i => [monthLabel(i.period), inr(i.amount), <Status key="s" tone={i.status === 'RECOVERED' ? 'ok' : 'info'}>{i.status === 'RECOVERED' ? 'Recovered' : 'Scheduled'}</Status>])} />
  </div>;
}

/* ═════════════ Full & final ═════════════ */
export function Settlements() {
  const page = useCurrentPage();
  const { can } = useHrms();
  const list = useApi<SettlementList>('/api/settlements');
  const [selected, setSelected] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const id = selected ?? list.data?.data[0]?.id ?? null;
  function create(employeeId: string, name: string) {
    void run(async () => { const s = await api<SettlementDetail>('/api/settlements', { body: { employeeId } }); setSelected(s.id); list.reload(); return `Draft settlement created for ${name}.`; });
  }
  return <>
    <PageHeading page={page} actions={list.data && list.data.data.length > 1 && <select aria-label="Settlement" value={id ?? ''} onChange={e => setSelected(e.target.value)}>{list.data.data.map(s => <option key={s.id} value={s.id}>{s.employee.name} · {dateText(s.lastWorkingDay)}</option>)}</select>} />
    <ErrorNote error={error} />
    {list.data && list.data.candidates.length > 0 && <section className="card" style={{ marginBottom: 15 }}><CardHead title="Serving notice, no settlement yet" icon={Users} />
      <div className="list">{list.data.candidates.map(c => <div className="list-row" key={c.id}><NameTag name={c.name} sub={`${c.code} · last day ${dateText(c.lastWorkingDay)}`} />
        {can('payroll', 'create') && <button className="button small primary push" disabled={busy} onClick={() => create(c.id, c.name)}><Plus size={14} /> Create settlement</button>}</div>)}</div>
    </section>}
    {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} />
      : id ? <SettlementView key={id} id={id} onChange={list.reload} /> : <section className="card"><div className="card-body"><Empty icon={FileSignature}>No settlements yet. They’re created for people serving notice.</Empty></div></section>}
  </>;
}

function SettlementView({ id, onChange }: { id: string; onChange: () => void }) {
  const { can } = useHrms();
  const s = useApi<SettlementDetail>(`/api/settlements/${id}`);
  const { busy, error, run } = useAction();
  const v = s.data;
  const sums = useMemo(() => v ? { payable: v.payable.reduce((n, l) => n + (l.amount ?? 0), 0), recoveries: v.recoveries.reduce((n, l) => n + (l.amount ?? 0), 0) } : null, [v]);
  if (!v) return <LoadState loading={s.loading} error={s.error} onRetry={s.reload} />;
  const post = (path: string, done: string, method = 'POST', body?: unknown) => void run(async () => { await api(`/api/settlements/${id}${path}`, { method, body }); s.reload(); onChange(); return done; });
  const masked = v.net === null;
  return <>
    {v.placeholderRules && <PlaceholderNote />}
    <ErrorNote error={error} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card">
        <CardHead title={`Settlement · ${v.employee.name}`} icon={FileSignature} subtitle={`${v.employee.designation} · joined ${dateText(v.employee.dateOfJoining)} · last working day ${dateText(v.lastWorkingDay)}`} action={<Status>{statusLabel(v.status)}</Status>} />
        <div className="card-body">
          <div className="payslip"><div className="payslip-cols">
            <div><div className="section-title" style={{ marginTop: 0 }}>Payable</div>{v.payable.map(l => <div className="payslip-line" key={l.label}><span>{l.label}{l.note && <small className="muted" style={{ display: 'block' }}>{l.note}</small>}</span><Money value={l.amount} /></div>)}
              {!masked && <div className="payslip-line total"><span>Total payable</span><span>{inr(sums!.payable)}</span></div>}</div>
            <div><div className="section-title" style={{ marginTop: 0 }}>Recoveries</div>{v.recoveries.length ? v.recoveries.map(l => <div className="payslip-line" key={l.label}><span>{l.label}</span><Money value={l.amount} /></div>) : <p className="muted small">None</p>}
              {!masked && v.recoveries.length > 0 && <div className="payslip-line total"><span>Total recoveries</span><span>{inr(sums!.recoveries)}</span></div>}</div>
          </div><div className="net-pay"><span>Net settlement</span><strong><Money value={v.net} /></strong></div></div>
          <p className="muted small" style={{ marginTop: 10 }}>{v.yearsOfService} years of service · {v.gratuityEligible ? 'gratuity included' : 'gratuity not applicable (under the minimum years)'}{v.employee.exitReason ? ` · ${v.employee.exitReason}` : ''}</p>
          <div className="button-row" style={{ marginTop: 10 }}>
            {!masked && <a className="button small secondary" href={`/api/settlements/${id}/statement`}><Download size={14} /> Statement PDF</a>}
            {v.status === 'DRAFT' && can('payroll', 'edit') && <button className="button small ghost" disabled={busy} onClick={() => post('/recalculate', 'Settlement recalculated from current records.')}><RotateCcw size={14} /> Recalculate</button>}
          </div>
        </div>
      </section>
      <section className="card">
        <CardHead title="Exit clearances" icon={Lock} subtitle="Each team signs off its own" />
        <div className="list">{v.clearances.map(c => <div className="list-row" key={c.key} style={{ alignItems: 'flex-start' }}>
          <div><strong>{c.label}</strong>{c.doneBy && <small>{c.doneBy}{c.doneAt ? ` · ${dateText(c.doneAt.slice(0, 10))}` : ''}</small>}{c.blocker && <small style={{ color: 'var(--warn-ink)' }}>{c.blocker}</small>}</div>
          <span className="push button-row"><Status tone={c.done ? 'ok' : 'warn'}>{c.done ? 'Cleared' : 'Pending'}</Status>
            {c.canChange && <button className="button small secondary" disabled={busy} onClick={() => post(`/clearances/${c.key}`, c.done ? 'Clearance reopened.' : 'Cleared.', 'PATCH', { done: !c.done })}>{c.done ? 'Reopen' : 'Clear'}</button>}</span>
        </div>)}</div>
        {v.status === 'DRAFT' && can('payroll', 'approve') && <div className="card-body">
          <button className="button primary" style={{ width: '100%' }} disabled={busy || !v.canApprove} onClick={() => { if (window.confirm('Approve this settlement?')) post('/approve', 'Settlement approved.'); }}>Approve settlement</button>
          {!v.canApprove && <p className="muted small" style={{ marginTop: 6 }}>Every clearance must be done first.</p>}
        </div>}
        {v.approvedBy && <div className="card-body muted small">Approved by {v.approvedBy}{v.approvedAt ? ` on ${dateText(v.approvedAt.slice(0, 10))}` : ''}.</div>}
      </section>
    </div>
  </>;
}
