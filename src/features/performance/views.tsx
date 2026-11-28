'use client';

import { Fragment, useState } from 'react';
import type { FormEvent } from 'react';
import { Award, CalendarClock, Check, ClipboardList, Heart, MessageSquare, MessagesSquare, Plus, Send, Target, TrendingUp } from 'lucide-react';
import { appraisalCycle, byId, employees, feedback as feedbackSeed, goals as goalSeed, me, oneOnOnes, pips, ratings } from '@/constants/hrms-data';
import { shortDate } from '@/lib/utils';
import { CardHead, DataTable, ModalBox, Progress, Stats, Status } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { Person } from '@/components/shared/person';
import { useHrms } from '@/providers/hrms-provider';
import { inScope } from '@/lib/scope';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ───────────── Goals ───────────── */
export function Goals() {
  const page = useCurrentPage();
  const { can, scope, toast } = useHrms();
  const [list, setList] = useState(goalSeed);
  const [owner, setOwner] = useState(me.id);
  const [adding, setAdding] = useState(false);
  const people = inScope(employees, scope('performance')).filter(e => list.some(g => g.ownerId === e.id) || e.id === me.id);
  const mine = list.filter(g => g.ownerId === owner);
  const weighted = mine.reduce((n, g) => n + g.progress * g.weight, 0) / Math.max(1, mine.reduce((n, g) => n + g.weight, 0));
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setList(l => [...l, { id: crypto.randomUUID(), ownerId: owner, type: String(f.get('type')), title: String(f.get('title')), weight: Number(f.get('weight')), progress: 0, due: String(f.get('due')), krs: [] }]);
    setAdding(false); toast('Goal added.');
  }
  return <>
    <PageHeading page={page} actions={<>
      <select aria-label="Goal owner" value={owner} onChange={e => setOwner(e.target.value)}>{people.map(e => <option key={e.id} value={e.id}>{e.id === me.id ? 'My goals' : e.name}</option>)}</select>
      {(owner === me.id || can('performance', 'create')) && <button className="button primary" onClick={() => setAdding(true)}><Plus size={17} /> Add goal</button>}
    </>} />
    <Stats items={[{ label: 'Goals', value: mine.length, icon: Target }, { label: 'Weighted progress', value: Math.round(weighted) + '%' }, { label: 'Total weight', value: mine.reduce((n, g) => n + g.weight, 0) + '%', hint: 'Should total 100% at goal lock' }]} />
    <div className="stack">{mine.map(g => <section className="card" key={g.id}>
      <CardHead title={g.title} icon={Target} subtitle={`${g.type} · weight ${g.weight}% · ${g.due}`} action={<span style={{ width: 180 }}><Progress value={g.progress} tone={g.progress >= 80 ? 'ok' : g.progress < 50 ? 'warn' : undefined} label="Progress" /></span>} />
      {g.krs.length > 0 && <div className="card-body chips">{g.krs.map((k, i) => <span className="chip" key={k}>{i < Math.round(g.progress / 100 * g.krs.length) ? <Check size={12} /> : null}{k}</span>)}</div>}
    </section>)}</div>
    {adding && <ModalBox title="Add goal" close={() => setAdding(false)}><form className="form-grid" onSubmit={add}>
      <label className="full">Goal<input name="title" required placeholder="Outcome you will deliver" /></label>
      <label>Type<select name="type"><option>OKR</option><option>KRA</option><option>KPI</option></select></label>
      <label>Weight (%)<input name="weight" type="number" min={5} max={100} defaultValue={20} /></label>
      <label className="full">Due<input name="due" defaultValue="Q1 2027" /></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setAdding(false)}>Cancel</button><button className="button primary">Add goal</button></div>
    </form></ModalBox>}
  </>;
}

/* ───────────── Feedback & 1:1s ───────────── */
export function Feedback() {
  const page = useCurrentPage();
  const { toast } = useHrms();
  const [list, setList] = useState(feedbackSeed);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = String(f.get('text')).trim();
    if (!text) return;
    setList(l => [{ from: me.id, to: String(f.get('to')), date: '2026-11-27', kind: String(f.get('kind')), text }, ...l]);
    event.currentTarget.reset(); toast('Feedback shared.');
  }
  return <>
    <PageHeading page={page} />
    <div className="two-grid even" style={{ marginTop: 0 }}>
      <div className="stack">
        <section className="card"><CardHead title="Give feedback" icon={Send} />
          <form className="card-body form-grid" onSubmit={send}>
            <label>To<select name="to">{employees.filter(e => e.id !== me.id).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
            <label>Type<select name="kind"><option>Praise</option><option>Constructive</option></select></label>
            <label className="full">Feedback<textarea name="text" rows={3} required maxLength={400} placeholder="Be specific about the behaviour and its impact" /></label>
            <div className="form-actions full"><button className="button primary"><Send size={16} /> Share</button></div>
          </form></section>
        <section className="card"><CardHead title="Feedback stream" icon={MessageSquare} />
          <ol className="timeline">{list.map((f, i) => <li key={i}><strong>{byId(f.from)?.name} → {byId(f.to)?.name}</strong> <span className={'status ' + (f.kind === 'Praise' ? 'ok' : 'info')} style={{ marginLeft: 6 }}>{f.kind === 'Praise' && <Heart size={11} />}{f.kind}</span><small>{shortDate(f.date)}</small><p>{f.text}</p></li>)}</ol>
        </section>
      </div>
      <section className="card"><CardHead title="1:1 meetings" icon={MessagesSquare} action={<button className="button small secondary" onClick={() => toast('1:1 scheduled and invite sent.')}><CalendarClock size={15} /> Schedule</button>} />
        <div className="list">{oneOnOnes.map(o => <div className="list-row" key={o.with} style={{ alignItems: 'flex-start' }}><Person id={o.with} sub={shortDate(o.date)} /><div className="push" style={{ display: 'grid', gap: 6, justifyItems: 'end' }}><Status>{o.status}</Status><div className="chips" style={{ justifyContent: 'flex-end' }}>{o.agenda.map(a => <span className="chip" key={a}>{a}</span>)}</div></div></div>)}</div>
      </section>
    </div>
  </>;
}

/* ───────────── Appraisal cycles ───────────── */
export function Appraisals() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [phase, setPhase] = useState(appraisalCycle.current);
  const [selfOpen, setSelfOpen] = useState(false);
  return <>
    <PageHeading page={page} kicker={appraisalCycle.window} actions={<>
      <button className="button secondary" onClick={() => setSelfOpen(true)}>My self-assessment</button>
      {can('performance', 'approve') && phase < appraisalCycle.phases.length - 1 && <button className="button primary" onClick={() => { setPhase(p => p + 1); toast(`Cycle moved to “${appraisalCycle.phases[phase + 1]}”.`); }}>Advance phase</button>}
    </>} />
    <section className="card"><CardHead title={appraisalCycle.name} icon={ClipboardList} subtitle="360-degree: self, peers, manager" />
      <div className="steps">{appraisalCycle.phases.map((p, i) => <div key={p} className={'step ' + (i < phase ? 'done' : i === phase ? 'current' : '')}><b>Phase {i + 1}</b><strong>{p}</strong></div>)}</div></section>
    <section className="card mt"><CardHead title="Participants" icon={ClipboardList} />
      <DataTable head={['Employee', 'Self-assessment', 'Peer feedback', 'Manager review', '']}
        rows={appraisalCycle.participants.map(p => [<Person key="p" id={p.id} />, <Status key="a">{p.self}</Status>, p.peers, <Status key="m">{p.manager}</Status>,
          can('performance', 'edit') && p.id !== me.id ? <button key="b" className="button small secondary" onClick={() => toast('Manager review form is simulated.')}>Review</button> : null])} />
    </section>
    {selfOpen && <ModalBox title="Self-assessment" close={() => setSelfOpen(false)}><form className="form-grid" onSubmit={e => { e.preventDefault(); setSelfOpen(false); toast('Self-assessment submitted.'); }}>
      {['Delivery against goals', 'Collaboration', 'Ownership'].map(q => <label key={q} className="full">{q}<select defaultValue="4"><option value="5">5 — Exceptional</option><option value="4">4 — Exceeds</option><option value="3">3 — Meets</option><option value="2">2 — Partially meets</option><option value="1">1 — Below</option></select></label>)}
      <label className="full">Key achievements<textarea rows={3} required defaultValue="Cut p95 latency from 410 ms to 270 ms; hired two engineers." /></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setSelfOpen(false)}>Save draft</button><button className="button primary">Submit</button></div>
    </form></ModalBox>}
  </>;
}

/* ───────────── PIP ───────────── */
export function Pip() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  return <>
    <PageHeading page={page} actions={can('performance', 'create') && <button className="button primary" onClick={() => toast('PIP template opened (simulated).')}><Plus size={17} /> New PIP</button>} />
    <p className="note" style={{ marginBottom: 14 }}><TrendingUp size={16} />PIPs are visible only to the employee, their manager, department head and HR.</p>
    <div className="two-grid even" style={{ marginTop: 0 }}>{pips.map(p => {
      const done = p.milestones.filter(m => m.done).length;
      return <section className="card" key={p.id}>
        <CardHead title={byId(p.employeeId)!.name} icon={TrendingUp} subtitle={`${p.id} · ${shortDate(p.start)} – ${shortDate(p.end)} · owner ${byId(p.owner)?.name}`} action={<Status>{p.status}</Status>} />
        <div className="card-body"><Progress value={done / p.milestones.length * 100} label="Milestones" />
          <div className="list" style={{ padding: 0, marginTop: 6 }}>{p.milestones.map(m => <div className="list-row" key={m.label}><span>{m.label}</span><span className="push"><Status tone={m.done ? 'ok' : 'warn'}>{m.done ? 'Met' : 'Open'}</Status></span></div>)}</div></div>
      </section>;
    })}</div>
  </>;
}

/* ───────────── Ratings & promotions ───────────── */
export function Promotions() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const box = (perf: number, pot: number) => ratings.filter(r => r.perf === perf && r.potential === pot);
  const labels: Record<string, string> = { '3-3': 'Star', '2-3': 'High potential', '1-3': 'Enigma', '3-2': 'High performer', '2-2': 'Core player', '1-2': 'Inconsistent', '3-1': 'Solid performer', '2-1': 'Effective', '1-1': 'Risk' };
  return <>
    <PageHeading page={page} kicker="Calibration · H1 2026" />
    <div className="two-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="9-box: performance × potential" icon={Award} />
        <div className="nine-box">
          {[3, 2, 1].map(pot => <Fragment key={pot}>
            <div className="axis y">{['', 'Low', 'Medium', 'High'][pot]}</div>
            {[1, 2, 3].map(perf => <div key={perf + '-' + pot} className={perf + pot >= 5 ? 'hi' : perf + pot <= 2 ? 'lo' : ''}><b>{labels[`${perf}-${pot}`]}</b><span className="avatars">{box(perf, pot).map(r => <span key={r.id} className={'avatar sm ' + byId(r.id)!.color} title={byId(r.id)!.name}>{byId(r.id)!.initials}</span>)}</span></div>)}
          </Fragment>)}
          <div className="axis" /><div className="axis">Low</div><div className="axis">Medium</div><div className="axis">High performance</div>
        </div>
      </section>
      <section className="card"><CardHead title="Recommendations" icon={Award} />
        <DataTable head={['Employee', 'Rating', 'Recommendation', '']} rows={ratings.map(r => [<Person key="p" id={r.id} />, <span key="s" className="score">{r.rating.toFixed(1)}</span>, r.recommendation,
          decisions[r.id] ? <Status key="d">{decisions[r.id]}</Status> : can('performance', 'approve') ? <button key="b" className="button small secondary" onClick={() => { setDecisions(d => ({ ...d, [r.id]: 'Approved' })); audit('Approved', `Recommendation · ${byId(r.id)?.name}`, r.recommendation); toast('Recommendation approved.'); }}>Approve</button> : null])} />
      </section>
    </div>
  </>;
}
