'use client';

import { useState } from 'react';
import { BarChart3, Building2, CheckCircle2, Download, FileDown, FileText, Lock, Printer, ShieldCheck, Sparkles, TrendingDown, Users, Wallet } from 'lucide-react';
import { attendanceTrend, attritionTrend, byId, costByDept, employees, headcountByDept, headcountTrend, months, payrollCost, regularizationByDept } from '@/constants/hrms-data';
import { inr, shortDate } from '@/lib/utils';
import { BarChart, CardHead, ChartCard, DataTable, HBarChart, LineChart, Stats, Tabs } from '@/components/ui';
import { Masked } from '@/components/shared/masked';
import { PageHeading } from '@/components/layout/page-heading';
import { useHrms } from '@/providers/hrms-provider';
import type { Series } from '@/components/ui';
import { inScope } from '@/lib/scope';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ═════════════ Analytics ═════════════ */
const pct = (v: number) => v.toFixed(1) + '%';

export function Dashboard() {
  const page = useCurrentPage();
  const { scope } = useHrms();
  return <>
    <PageHeading page={page} kicker={<><ShieldCheck size={14} /> Data scope: {scope('analytics')}</>} />
    <Stats items={[
      { label: 'Headcount', value: headcountTrend.at(-1), icon: Users, hint: '+13 in 12 months', trend: 'up' },
      { label: 'Monthly attrition', value: pct(attritionTrend.at(-1)!), icon: TrendingDown, hint: '+0.3 pts vs October', trend: 'down' },
      { label: 'Attendance rate', value: pct(attendanceTrend.at(-1)!), icon: CheckCircle2, hint: 'November' },
      { label: 'Open positions', value: 4, icon: Building2, hint: '2 offers out' },
    ]} />
    <div className="two-grid even" style={{ marginTop: 0 }}>
      <ChartCard title="Headcount" icon={Users} subtitle="End of month, last 12 months" table={{ head: ['Month', 'Headcount'], rows: months.map((m, i) => [m, headcountTrend[i]]), numeric: [1] }}>
        <LineChart labels={months} values={headcountTrend} domain={[55, 80]} format={v => String(Math.round(v))} />
      </ChartCard>
      <ChartCard title="Monthly attrition" icon={TrendingDown} subtitle="Exits ÷ average headcount" table={{ head: ['Month', 'Attrition'], rows: months.map((m, i) => [m, pct(attritionTrend[i])]), numeric: [1] }}>
        <LineChart labels={months} values={attritionTrend} domain={[0, 2.5]} format={pct} />
      </ChartCard>
      <ChartCard title="Headcount by department" icon={Building2} subtitle="November 2026" table={{ head: ['Department', 'Headcount'], rows: headcountByDept.map(d => [d.label, d.value]), numeric: [1] }}>
        <HBarChart data={headcountByDept} format={v => String(v)} />
      </ChartCard>
      <ChartCard title="Attendance rate" icon={CheckCircle2} subtitle="Present days ÷ working days" table={{ head: ['Month', 'Attendance'], rows: months.map((m, i) => [m, pct(attendanceTrend[i])]), numeric: [1] }}>
        <LineChart labels={months} values={attendanceTrend} domain={[92, 98]} format={pct} />
      </ChartCard>
    </div>
  </>;
}

const costSeries: Series[] = [
  { key: 'fixed', label: 'Fixed pay', color: 'var(--series-1)' },
  { key: 'variable', label: 'Variable pay', color: 'var(--series-2)' },
  { key: 'employer', label: 'Employer contributions', color: 'var(--series-3)' },
];
export function PayrollCost() {
  const page = useCurrentPage();
  const { sees, role, toast } = useHrms();
  const lakhs = (v: number) => `₹${v.toFixed(v < 10 ? 1 : 0)}L`;
  if (!sees('salary')) return <>
    <PageHeading page={page} />
    <section className="card"><div className="empty"><Lock size={30} /><p>Payroll cost figures are restricted by field-level access. Your role ({role}) can’t view salary data.</p></div></section>
  </>;
  const last = payrollCost.at(-1)!.values;
  return <>
    <PageHeading page={page} actions={<button className="button secondary" onClick={() => toast('Payroll cost report exported (Excel).')}><Download size={17} /> Export</button>} />
    <Stats items={[
      { label: 'November cost', value: lakhs(last.fixed + last.variable + last.employer), icon: Wallet },
      { label: 'Variable share', value: pct(last.variable / (last.fixed + last.variable + last.employer) * 100), hint: 'Q3 sales commission paid' },
      { label: 'Cost per employee', value: inr(Math.round((last.fixed + last.variable + last.employer) * 100000 / 75)), hint: 'Monthly' },
    ]} />
    <div className="two-grid" style={{ marginTop: 0 }}>
      <ChartCard title="Monthly payroll cost" icon={BarChart3} subtitle="₹ lakh, June – November 2026" legend={costSeries}
        table={{ head: ['Month', ...costSeries.map(s => s.label), 'Total'], rows: payrollCost.map(d => [d.label, ...costSeries.map(s => lakhs(d.values[s.key as keyof typeof d.values])), lakhs(d.values.fixed + d.values.variable + d.values.employer)]), numeric: [1, 2, 3, 4] }}>
        <BarChart data={payrollCost} series={costSeries} format={lakhs} />
      </ChartCard>
      <ChartCard title="Cost by department" icon={Building2} subtitle="₹ lakh, November 2026" table={{ head: ['Department', 'Cost'], rows: costByDept.map(d => [d.label, lakhs(d.value)]), numeric: [1] }}>
        <HBarChart data={[...costByDept].sort((a, b) => b.value - a.value)} format={lakhs} />
      </ChartCard>
    </div>
  </>;
}

/* ───────────── Report builder ───────────── */
type Dataset = 'employees' | 'regularization';
const datasets: Record<Dataset, { label: string; columns: string[] }> = {
  employees: { label: 'Employees', columns: ['ID', 'Name', 'Department', 'Designation', 'Grade', 'Manager', 'Location', 'Joined', 'Status', 'Annual CTC'] },
  regularization: { label: 'Regularization by department', columns: ['Department', 'Requests', 'Approved', 'Rejected', 'Repeat requesters', 'Attendance %'] },
};
export function ReportBuilder() {
  const page = useCurrentPage();
  const { toast, sees, scope, audit } = useHrms();
  const [dataset, setDataset] = useState<Dataset>('employees');
  const [columns, setColumns] = useState<string[]>(['Name', 'Department', 'Designation', 'Status']);
  const [dept, setDept] = useState('');
  const [tab, setTab] = useState<'build' | 'saved'>('build');
  const available = datasets[dataset].columns.filter(c => c !== 'Annual CTC' || sees('salary'));
  const chosen = available.filter(c => columns.includes(c));
  const source: Record<string, string | number>[] = dataset === 'employees'
    ? inScope(employees, scope('analytics')).filter(e => !dept || e.dept === dept).map(e => ({ ID: e.id, Name: e.name, Department: e.dept, Designation: e.post, Grade: e.grade, Manager: byId(e.managerId)?.name ?? '—', Location: e.location, Joined: e.joined, Status: e.status, 'Annual CTC': e.ctc }))
    : regularizationByDept.filter(r => !dept || r.dept === dept).map(r => ({ Department: r.dept, Requests: r.requests, Approved: r.approved, Rejected: r.rejected, 'Repeat requesters': r.repeat, 'Attendance %': r.attendance }));
  function exportCsv() {
    const escape = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
    const csv = [chosen.map(escape).join(','), ...source.map(row => chosen.map(c => escape(row[c])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `nevon-${dataset}-report.csv` });
    a.click(); URL.revokeObjectURL(url);
    audit('Exported', `Custom report · ${datasets[dataset].label}`, `${source.length} rows, CSV`); toast('Report exported — opens in Excel.');
  }
  return <>
    <PageHeading page={page} actions={<>
      <button className="button secondary" onClick={() => window.print()}><Printer size={17} /> PDF</button>
      <button className="button primary" disabled={!chosen.length} onClick={exportCsv}><FileDown size={17} /> Export to Excel</button>
    </>} />
    <Tabs label="Report builder" value={tab} onChange={setTab} tabs={[{ id: 'build', label: 'Build' }, { id: 'saved', label: 'Saved reports', count: 3 }]} />
    {tab === 'build' ? <div className="split-grid" style={{ marginTop: 0, gridTemplateColumns: 'minmax(240px,320px) minmax(0,1fr)' }}>
      <section className="card no-print"><CardHead title="Configure" icon={Sparkles} />
        <div className="card-body" style={{ display: 'grid', gap: 12 }}>
          <label className="field">Dataset<select value={dataset} onChange={e => { const d = e.target.value as Dataset; setDataset(d); setColumns(datasets[d].columns.slice(0, 4)); }}>{Object.entries(datasets).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="field">Department<select value={dept} onChange={e => setDept(e.target.value)}><option value="">All departments</option>{[...new Set(employees.map(e => e.dept))].map(d => <option key={d}>{d}</option>)}</select></label>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="field" style={{ marginBottom: 6 }}>Columns</legend>
            {available.map(c => <label key={c} className="radio-row" style={{ marginTop: 4 }}><input type="checkbox" className="check" checked={columns.includes(c)} onChange={e => setColumns(cols => e.target.checked ? [...cols, c] : cols.filter(x => x !== c))} />{c}</label>)}
            {!sees('salary') && dataset === 'employees' && <p className="muted small" style={{ marginTop: 6 }}><Lock size={12} /> Annual CTC hidden by field-level access.</p>}
          </fieldset>
        </div></section>
      <section className="card"><CardHead title={`Preview · ${datasets[dataset].label}`} icon={FileText} subtitle={`${source.length} rows · ${chosen.length} columns`} />
        <DataTable head={chosen} rows={source.map(row => chosen.map(c => c === 'Annual CTC' ? <Masked key={c} field="salary">{inr(Number(row[c]))}</Masked> : row[c]))} empty="Choose at least one column." /></section>
    </div> : <section className="card"><CardHead title="Saved reports" icon={FileText} />
      <DataTable head={['Report', 'Owner', 'Schedule', 'Last run']} rows={[['Monthly headcount by department', 'Ananya Rao', 'Monthly · 1st', shortDate('2026-11-01')], ['Probation confirmations due', 'Nisha Sharma', 'Weekly · Monday', shortDate('2026-11-23')], ['Regularization outliers', 'Ananya Rao', 'On demand', shortDate('2026-11-20')]]} /></section>}
  </>;
}
