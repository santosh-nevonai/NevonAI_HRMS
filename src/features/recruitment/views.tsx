'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarClock, ClipboardList, FileSignature, Plus, Search, Star, Upload, Video } from 'lucide-react';
import { byId, candidates as candidateSeed, interviews as interviewSeed, me, pipelineStages, preboarding, requisitions as reqSeed } from '@/constants/hrms-data';
import { shortDate } from '@/lib/utils';
import type { Candidate, Stage } from '@/types/hrms';
import { CardHead, DataTable, ModalBox, Progress, Stats, Status, Tabs } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { Person } from '@/components/shared/person';
import { ReadOnlyNote } from '@/components/shared/masked';
import { useHrms } from '@/providers/hrms-provider';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ═════════════ Recruitment ═════════════ */
export function Requisitions() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [list, setList] = useState(reqSeed);
  const [adding, setAdding] = useState(false);
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const id = `REQ-${45 + list.length - 4}`;
    setList(l => [{ id, title: String(f.get('title')), dept: String(f.get('dept')), openings: Number(f.get('openings')), raisedBy: me.id, budget: String(f.get('budget')), status: 'Pending dept head', chain: 'Dept head … · HR Admin · Finance' }, ...l]);
    audit('Created', `Requisition ${id}`, String(f.get('title'))); setAdding(false); toast(`${id} submitted for approval.`);
  }
  return <>
    <PageHeading page={page} actions={can('recruitment', 'create') && <button className="button primary" onClick={() => setAdding(true)}><Plus size={17} /> Raise requisition</button>} />
    <Stats items={[{ label: 'Open positions', value: list.filter(r => r.status === 'Approved').reduce((n, r) => n + r.openings, 0), icon: ClipboardList }, { label: 'Awaiting approval', value: list.filter(r => r.status.startsWith('Pending')).length }, { label: 'Avg. time to approve', value: '2.4 days' }]} />
    <section className="card"><CardHead title="Requisitions" icon={ClipboardList} />
      <DataTable head={['Requisition', 'Department', 'Openings', 'Raised by', 'Budget', 'Approval chain', 'Status', '']} numeric={[2]}
        rows={list.map(r => [<span key="t"><strong>{r.title}</strong><br /><small className="muted">{r.id}</small></span>, r.dept, r.openings, <Person key="p" id={r.raisedBy} />, r.budget, <span key="c" className="small muted">{r.chain}</span>, <Status key="s">{r.status}</Status>,
          can('recruitment', 'approve') && r.status.startsWith('Pending') ? <button key="b" className="button small primary" onClick={() => { setList(l => l.map(x => x.id === r.id ? { ...x, status: 'Approved', chain: 'All levels ✓' } : x)); toast(`${r.id} approved.`); }}>Approve</button> : null])} />
    </section>
    {adding && <ModalBox title="Raise requisition" close={() => setAdding(false)}><form className="form-grid" onSubmit={add}>
      <label className="full">Job title<input name="title" required /></label>
      <label>Department<select name="dept">{['Engineering', 'Product Design', 'People Operations', 'Finance', 'Sales'].map(d => <option key={d}>{d}</option>)}</select></label>
      <label>Openings<input name="openings" type="number" min={1} defaultValue={1} /></label>
      <label className="full">Budget range<input name="budget" required placeholder="₹18L – ₹24L" /></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setAdding(false)}>Cancel</button><button className="button primary">Submit for approval</button></div>
    </form></ModalBox>}
  </>;
}

export function Candidates() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [list, setList] = useState(candidateSeed);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [open, setOpen] = useState<Candidate | null>(null);
  const editable = can('recruitment', 'edit');
  const shown = list.filter(c => (!role || c.role === role) && c.name.toLowerCase().includes(query.toLowerCase()));
  function move(id: string, stage: Stage) {
    const c = list.find(x => x.id === id);
    if (!c || c.stage === stage) return;
    setList(l => l.map(x => x.id === id ? { ...x, stage } : x)); audit('Moved', `Candidate ${c.name}`, `${c.stage} → ${stage}`); toast(`${c.name} moved to ${stage}.`);
  }
  return <>
    <PageHeading page={page} actions={can('recruitment', 'create') && <button className="button primary" onClick={() => toast('Candidate import is simulated.')}><Upload size={17} /> Add candidate</button>} />
    <div className="filters">
      <label className="input-search"><Search size={18} /><input aria-label="Search candidates" placeholder="Search candidates" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <select aria-label="Role" value={role} onChange={e => setRole(e.target.value)}><option value="">All roles</option>{[...new Set(list.map(c => c.role))].map(r => <option key={r}>{r}</option>)}</select>
    </div>
    <div className="kanban">{pipelineStages.map(stage => {
      const items = shown.filter(c => c.stage === stage);
      return <div key={stage} className={'kanban-col' + (over === stage ? ' drop' : '')} onDragOver={e => { if (drag) { e.preventDefault(); setOver(stage); } }} onDragLeave={() => setOver(null)} onDrop={e => { e.preventDefault(); if (drag) move(drag, stage); setDrag(null); setOver(null); }}>
        <header><span>{stage}</span><span className="count chip">{items.length}</span></header>
        {items.map(c => <article key={c.id} className="kanban-card" draggable={editable} onDragStart={() => setDrag(c.id)} onDragEnd={() => setDrag(null)} onClick={() => setOpen(c)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setOpen(c); }}>
          <div className="row"><span className="person"><span className={'avatar sm ' + c.color}>{c.name.split(' ').map(p => p[0]).join('')}</span><strong>{c.name}</strong></span></div>
          <small>{c.role}</small>
          <div className="row"><span className="chip">{c.source} · {c.exp}</span>{c.rating > 0 && <span className="stars" aria-label={`${c.rating} of 5`}>{Array.from({ length: c.rating }, (_, i) => <Star key={i} size={11} fill="currentColor" />)}</span>}</div>
        </article>)}
      </div>;
    })}</div>
    {open && <ModalBox title={open.name} close={() => setOpen(null)}>
      <dl className="kv"><div><dt>Applied for</dt><dd>{open.role}</dd></div><div><dt>Stage</dt><dd><Status>{open.stage}</Status></dd></div><div><dt>Source</dt><dd>{open.source}</dd></div><div><dt>Experience</dt><dd>{open.exp}</dd></div></dl>
      {editable && <><h3 className="section-title">Move to stage</h3><div className="chips">{pipelineStages.map(s => <button key={s} className={'button small ' + (s === open.stage ? 'primary' : 'secondary')} onClick={() => { move(open.id, s); setOpen({ ...open, stage: s }); }}>{s}</button>)}</div></>}
    </ModalBox>}
  </>;
}

export function Interviews() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [list, setList] = useState(interviewSeed);
  const [scoring, setScoring] = useState<number | null>(null);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const scores = ['Problem solving', 'Technical depth', 'Communication', 'Culture add'].map(k => Number(f.get(k)));
    const score = scores.reduce((a, b) => a + b, 0) / scores.length;
    setList(l => l.map((x, i) => i === scoring ? { ...x, feedback: { score, verdict: String(f.get('verdict')) } } : x));
    setScoring(null); toast('Interview feedback captured.');
  }
  return <>
    <PageHeading page={page} actions={can('recruitment', 'create') && <button className="button primary" onClick={() => toast('Interview scheduled; calendar invites sent to the panel.')}><CalendarClock size={17} /> Schedule interview</button>} />
    <section className="card"><CardHead title="Interview schedule" icon={CalendarClock} />
      <DataTable head={['Candidate', 'Round', 'When', 'Panel', 'Mode', 'Feedback', '']}
        rows={list.map((iv, i) => [<strong key="c">{iv.candidate}</strong>, iv.round, iv.when, <span key="p" className="chips">{iv.panel.map(id => <span key={id} className={'avatar sm ' + byId(id)!.color} title={byId(id)!.name}>{byId(id)!.initials}</span>)}</span>, <span key="m" className="chip">{iv.mode === 'Video' && <Video size={12} />}{iv.mode}</span>,
          iv.feedback ? <span key="f" className="person"><span className="score">{iv.feedback.score.toFixed(1)}</span><Status tone="ok">{iv.feedback.verdict}</Status></span> : <Status tone="warn">Awaited</Status>,
          !iv.feedback && can('recruitment', 'edit') ? <button key="b" className="button small secondary" onClick={() => setScoring(i)}>Add feedback</button> : null])} />
    </section>
    {scoring !== null && <ModalBox title={`Scorecard · ${list[scoring].candidate}`} close={() => setScoring(null)}><form className="form-grid" onSubmit={save}>
      {['Problem solving', 'Technical depth', 'Communication', 'Culture add'].map(k => <label key={k}>{k}<select name={k} defaultValue="4">{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n}</option>)}</select></label>)}
      <label className="full">Recommendation<select name="verdict"><option>Strong hire</option><option>Hire</option><option>No hire</option></select></label>
      <label className="full">Notes<textarea rows={3} placeholder="Evidence for your scores" /></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setScoring(null)}>Cancel</button><button className="button primary">Submit scorecard</button></div>
    </form></ModalBox>}
  </>;
}

export function Offers() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [tab, setTab] = useState<'offer' | 'pre'>('offer');
  return <>
    <PageHeading page={page} />
    <ReadOnlyNote module="recruitment" />
    <Tabs label="Offers" value={tab} onChange={setTab} tabs={[{ id: 'offer', label: 'Offer letter' }, { id: 'pre', label: 'Pre-boarding documents', count: preboarding.length }]} />
    {tab === 'offer' ? <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="Neel Desai · Senior Backend Engineer" icon={FileSignature} action={<Status tone="warn">Draft</Status>} />
        <div className="card-body"><div className="letter">
          <h3>Offer of employment</h3>
          <p>Dear Neel,</p>
          <p>We are pleased to offer you the position of <strong>Senior Backend Engineer (L4)</strong> in the Platform team at NevonAI Pvt. Ltd., reporting to Samir Thakur, Tech Lead. Your proposed date of joining is <strong>4 January 2027</strong> at our Bengaluru office.</p>
          <p>Your annual cost to company will be <strong>₹32,00,000</strong>, with the component breakup set out in Annexure A under the Standard — L3/L4 salary structure.</p>
          <p>This offer is subject to satisfactory background verification and the documents listed in your pre-boarding checklist.</p>
          <p>Warm regards,<br />Ananya Rao, People Operations Lead</p>
        </div></div></section>
      <section className="card"><CardHead title="Generate & send" icon={FileSignature} />
        <div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <label className="field">Template<select><option>Standard offer — India</option><option>Offer with joining bonus</option><option>Internship offer</option></select></label>
          <label className="field">Offer expires<input type="date" defaultValue="2026-12-04" /></label>
          {can('recruitment', 'approve') && <button className="button primary" onClick={() => toast('Offer letter sent for e-signature.')}>Send for e-signature</button>}
          <button className="button secondary" onClick={() => toast('Offer PDF downloaded.')}>Download PDF</button>
        </div></section>
    </div> : <div className="two-grid even" style={{ marginTop: 0 }}>{preboarding.map(p => {
      const docs = Object.entries(p.docs);
      const got = docs.filter(([, ok]) => ok).length;
      return <section className="card" key={p.candidate}><CardHead title={p.candidate} icon={Upload} subtitle={`Joins ${shortDate(p.joining)}`} />
        <div className="card-body"><Progress value={got / docs.length * 100} tone={got === docs.length ? 'ok' : undefined} label="Documents received" />
          <div className="list" style={{ padding: 0, marginTop: 6 }}>{docs.map(([d, ok]) => <div className="list-row" key={d}><span>{d}</span><span className="push"><Status tone={ok ? 'ok' : 'warn'}>{ok ? 'Received' : 'Pending'}</Status></span></div>)}</div>
          <button className="button secondary small" style={{ marginTop: 8 }} onClick={() => toast(`Reminder sent to ${p.candidate}.`)}>Send reminder</button></div></section>;
    })}</div>}
  </>;
}

