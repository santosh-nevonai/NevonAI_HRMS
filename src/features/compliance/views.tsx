'use client';

import { useState } from 'react';
import { Activity, Download, FileText, Scale, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { auditLog as auditSeed, byId, cases, policies as policySeed, registers } from '@/constants/hrms-data';
import { shortDate } from '@/lib/utils';
import { CardHead, DataTable, Progress, Stats, Status } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { useHrms } from '@/providers/hrms-provider';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ═════════════ Compliance ═════════════ */
export function Registers() {
  const page = useCurrentPage();
  const { toast, can } = useHrms();
  return <>
    <PageHeading page={page} actions={can('compliance', 'create') && <button className="button primary" onClick={() => toast('All registers regenerated from current HR records.')}>Regenerate all</button>} />
    <section className="card"><CardHead title="Registers" icon={ScrollText} subtitle="Generated automatically from employee, attendance, leave and payroll data" />
      <DataTable head={['Register', 'Act', 'Entries', 'Last updated', '']} numeric={[2]}
        rows={registers.map(r => [<strong key="n">{r.name}</strong>, r.act, r.entries, shortDate(r.updated), <div key="b" className="button-row"><button className="button small secondary" onClick={() => toast(`${r.name} downloaded (PDF).`)}><Download size={14} /> PDF</button><button className="button small ghost" onClick={() => toast(`${r.name} downloaded (Excel).`)}>Excel</button></div>])} />
    </section>
  </>;
}

export function Policies() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [list, setList] = useState(policySeed);
  const [acked, setAcked] = useState<Set<string>>(new Set(['Code of conduct', 'Leave & holiday policy', 'POSH policy']));
  function ack(title: string) {
    setAcked(a => new Set(a).add(title)); setList(l => l.map(p => p.title === title ? { ...p, acknowledged: p.acknowledged + 1 } : p));
    audit('Acknowledged', `Policy · ${title}`, 'Self'); toast(`You acknowledged the ${title}.`);
  }
  return <>
    <PageHeading page={page} actions={can('compliance', 'create') && <button className="button primary" onClick={() => toast('Policy upload is simulated.')}>Publish policy</button>} />
    <Stats items={[{ label: 'Policies', value: list.length, icon: FileText }, { label: 'Pending my acknowledgment', value: list.filter(p => !acked.has(p.title)).length }, { label: 'Org-wide acknowledgment', value: Math.round(list.reduce((n, p) => n + p.acknowledged, 0) / list.reduce((n, p) => n + p.total, 0) * 100) + '%' }]} />
    <section className="card"><CardHead title="Policy repository" icon={FileText} />
      <DataTable head={['Policy', 'Version', 'Updated', 'Acknowledged', '']}
        rows={list.map(p => [<span key="t"><strong>{p.title}</strong>{p.mandatory && <span className="chip" style={{ marginLeft: 6 }}>Mandatory</span>}</span>, p.version, shortDate(p.updated), <span key="a" style={{ display: 'block', minWidth: 160 }}><Progress value={p.acknowledged / p.total * 100} tone={p.acknowledged === p.total ? 'ok' : undefined} label="Acknowledged" /></span>,
          acked.has(p.title) ? <Status key="s" tone="ok">You acknowledged</Status> : <button key="b" className="button small primary" onClick={() => ack(p.title)}>Read & acknowledge</button>])} />
    </section>
  </>;
}

export function Audit() {
  const page = useCurrentPage();
  const { auditLog, toast } = useHrms();
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('');
  const all = [...auditLog, ...auditSeed];
  const rows = all.filter(a => (!action || a.action === action) && [a.actor, a.target, a.detail, a.role].some(v => v.toLowerCase().includes(query.toLowerCase())));
  return <>
    <PageHeading page={page} actions={<button className="button secondary" onClick={() => toast('Audit log exported (CSV).')}><Download size={17} /> Export</button>} />
    <p className="note" style={{ marginBottom: 14 }}><ShieldCheck size={16} />Immutable log. Actions you take in this demo (approvals, reassignments, permission changes) appear at the top.</p>
    <section className="card"><CardHead title="Activity" icon={Activity} subtitle={`${rows.length} events`} />
      <div className="card-body" style={{ paddingBottom: 0 }}><div className="filters">
        <label className="input-search"><Search size={18} /><input aria-label="Search audit log" placeholder="Search actor, record or detail" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <select aria-label="Action" value={action} onChange={e => setAction(e.target.value)}><option value="">All actions</option>{[...new Set(all.map(a => a.action))].map(a => <option key={a}>{a}</option>)}</select>
      </div></div>
      <DataTable head={['When', 'Actor', 'Role', 'Action', 'Record', 'Detail']} rows={rows.map(a => [<span key="w" className="small">{a.at}</span>, <strong key="a">{a.actor}</strong>, <span key="r" className="chip">{a.role}</span>, <Status key="s" tone="info">{a.action}</Status>, a.target, <span key="d" className="muted">{a.detail}</span>])} />
    </section>
  </>;
}

export function Cases() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [open, setOpen] = useState(cases[0].id);
  const c = cases.find(x => x.id === open)!;
  return <>
    <PageHeading page={page} actions={<button className="button primary" onClick={() => toast('Grievance form opened — you can submit anonymously.')}>Raise grievance</button>} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="Cases" icon={Scale} />
        <DataTable head={['Case', 'Type', 'Subject', 'Severity', 'Owner', 'Status']} onRow={i => setOpen(cases[i].id)}
          rows={cases.map(x => [<strong key="i">{x.id}</strong>, x.kind, x.subject, <Status key="v" tone={x.severity === 'High' ? 'bad' : x.severity === 'Medium' ? 'warn' : 'info'}>{x.severity}</Status>, byId(x.owner)?.name, <Status key="s">{x.status}</Status>])} />
      </section>
      <section className="card"><CardHead title={c.id} icon={Scale} subtitle={c.subject} />
        <div className="card-body"><dl className="kv">
          <div><dt>Raised by</dt><dd>{byId(c.raisedBy)?.name ?? c.raisedBy}</dd></div><div><dt>Against</dt><dd>{byId(c.against)?.name ?? c.against}</dd></div>
          <div><dt>Opened</dt><dd>{shortDate(c.opened)}</dd></div><div><dt>Status</dt><dd><Status>{c.status}</Status></dd></div>
        </dl></div>
        <ol className="timeline"><li><strong>Case opened</strong><small>{shortDate(c.opened)}</small></li><li><strong>Assigned to {byId(c.owner)?.name}</strong><small>Within 24h SLA</small></li><li><strong>{c.status}</strong><small>Latest update</small></li></ol>
        {can('compliance', 'edit') && <div className="card-body button-row"><button className="button small secondary" onClick={() => toast('Note added to case.')}>Add note</button><button className="button small primary" onClick={() => toast(`${c.id} closed.`)}>Close case</button></div>}
      </section>
    </div>
  </>;
}

