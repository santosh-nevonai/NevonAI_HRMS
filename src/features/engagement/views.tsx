'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Headset, Megaphone, Plus, Send, Vote } from 'lucide-react';
import { announcements as announcementSeed } from '@/constants/demo-data';
import { byId, me, surveys as surveySeed, tickets as ticketSeed } from '@/constants/hrms-data';
import { shortDate } from '@/lib/utils';
import type { Ticket } from '@/types/hrms';
import { CardHead, DataTable, ModalBox, Stats, Status, Tabs } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { useHrms } from '@/providers/hrms-provider';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ═════════════ Engagement ═════════════ */
export function Announcements() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [list, setList] = useState(announcementSeed.map(a => ({ ...a, pinned: false })));
  const [composing, setComposing] = useState(false);
  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const title = String(f.get('title')).trim();
    setList(l => [{ title, date: 'Nov 27', summary: String(f.get('summary')).trim(), team: String(f.get('audience')), pinned: f.get('pinned') === 'on' }, ...l]);
    audit('Published', 'Announcement', title); setComposing(false); toast('Announcement published to the notice board.');
  }
  const sorted = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return <>
    <PageHeading page={page} actions={can('engagement', 'edit') && <button className="button primary" onClick={() => setComposing(true)}><Plus size={17} /> New announcement</button>} />
    <section className="card"><CardHead title="Notice board" icon={Megaphone} />
      <div className="list">{sorted.map(a => <article className="list-row" key={a.title} style={{ alignItems: 'flex-start' }}><span className="tile-icon"><Megaphone size={18} /></span><div><strong>{a.title}</strong>{a.pinned && <span className="chip" style={{ marginLeft: 6 }}>Pinned</span>}<small>{a.date} · {a.team}</small><p>{a.summary}</p></div></article>)}</div>
    </section>
    {composing && <ModalBox title="New announcement" close={() => setComposing(false)}><form className="form-grid" onSubmit={post}>
      <label className="full">Title<input name="title" required maxLength={80} /></label>
      <label className="full">Message<textarea name="summary" rows={4} required maxLength={500} /></label>
      <label>Audience<select name="audience"><option>Everyone</option><option>Engineering</option><option>Sales</option><option>People Operations</option></select></label>
      <label style={{ alignContent: 'end' }}><span className="switch"><input type="checkbox" name="pinned" /><i />Pin to top</span></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setComposing(false)}>Cancel</button><button className="button primary"><Send size={16} /> Publish</button></div>
    </form></ModalBox>}
  </>;
}

export function Surveys() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [list, setList] = useState(surveySeed);
  const [voted, setVoted] = useState<Record<string, number>>({});
  const [choice, setChoice] = useState<Record<string, number>>({});
  function vote(id: string) {
    const option = choice[id];
    if (option === undefined) return;
    setVoted(v => ({ ...v, [id]: option }));
    setList(l => l.map(s => s.id !== id ? s : { ...s, responses: s.responses + 1, votes: s.votes.map((n, i) => i === option ? n + 1 : n) }));
    toast('Response recorded. Thank you!');
  }
  return <>
    <PageHeading page={page} actions={can('engagement', 'edit') && <button className="button primary" onClick={() => toast('Survey builder is simulated.')}><Plus size={17} /> New survey</button>} />
    <div className="two-grid even" style={{ marginTop: 0 }}>{list.map(s => {
      const total = s.votes.reduce((a, b) => a + b, 0);
      const showResults = voted[s.id] !== undefined || can('engagement', 'edit');
      return <section className="card" key={s.id}>
        <CardHead title={s.title} icon={Vote} subtitle={`${s.kind} · closes ${shortDate(s.closes)} · ${s.responses}/${s.audience} responded${s.anonymous ? ' · anonymous' : ''}`} />
        <div className="card-body"><p style={{ fontWeight: 650, marginBottom: 10 }}>{s.question}</p>
          {voted[s.id] === undefined && <>
            {s.options.map((o, i) => <label key={o} className="radio-row"><input type="radio" name={s.id} checked={choice[s.id] === i} onChange={() => setChoice(c => ({ ...c, [s.id]: i }))} />{o}</label>)}
            <button className="button primary small" style={{ marginTop: 10 }} disabled={choice[s.id] === undefined} onClick={() => vote(s.id)}>Submit response</button>
          </>}
          {showResults && <div style={{ marginTop: voted[s.id] === undefined ? 16 : 0 }}>{voted[s.id] === undefined && <div className="section-title" style={{ marginTop: 0 }}>Results so far</div>}
            {s.options.map((o, i) => <div className="poll-option" key={o}><div className="row"><span>{o}{voted[s.id] === i && <Check size={14} style={{ marginLeft: 5, verticalAlign: -2 }} />}</span><strong>{Math.round(s.votes[i] / total * 100)}%</strong></div><span className="progress"><span style={{ width: s.votes[i] / total * 100 + '%' }} /></span></div>)}
          </div>}
        </div></section>;
    })}</div>
  </>;
}

export function Helpdesk() {
  const page = useCurrentPage();
  const { can, toast, audit } = useHrms();
  const [list, setList] = useState(ticketSeed);
  const agent = can('engagement', 'edit');
  const [tab, setTab] = useState<'mine' | 'queue'>(agent ? 'queue' : 'mine');
  const [raising, setRaising] = useState(false);
  const rows = tab === 'mine' ? list.filter(t => t.raisedBy === me.id) : list.filter(t => t.status !== 'Resolved');
  function raise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const id = `HD-${1047 + list.length - ticketSeed.length}`;
    setList(l => [{ id, subject: String(f.get('subject')), category: String(f.get('category')), raisedBy: me.id, opened: '2026-11-27', priority: f.get('priority') as Ticket['priority'], status: 'Open', assignee: 'NV-018' }, ...l]);
    setRaising(false); setTab('mine'); toast(`${id} raised. HR usually replies within one working day.`);
  }
  const resolve = (t: Ticket) => { setList(l => l.map(x => x.id === t.id ? { ...x, status: 'Resolved' } : x)); audit('Resolved', `Ticket ${t.id}`, t.subject); toast(`${t.id} resolved.`); };
  return <>
    <PageHeading page={page} actions={<button className="button primary" onClick={() => setRaising(true)}><Plus size={17} /> Raise a query</button>} />
    {agent && <Stats items={[{ label: 'Open', value: list.filter(t => t.status === 'Open').length, icon: Headset }, { label: 'In progress', value: list.filter(t => t.status === 'In progress').length }, { label: 'Avg. first response', value: '5h 20m' }]} />}
    <section className="card">
      <Tabs label="Tickets" value={tab} onChange={setTab} tabs={[{ id: 'mine', label: 'My queries', count: list.filter(t => t.raisedBy === me.id).length }, ...(agent ? [{ id: 'queue' as const, label: 'HR queue', count: list.filter(t => t.status !== 'Resolved').length }] : [])]} />
      <DataTable head={['Ticket', 'Subject', 'Category', 'Raised by', 'Priority', 'Assignee', 'Status', '']}
        rows={rows.map(t => [<strong key="i">{t.id}</strong>, t.subject, t.category, byId(t.raisedBy)?.name, <Status key="p" tone={t.priority === 'High' ? 'bad' : t.priority === 'Medium' ? 'warn' : 'info'}>{t.priority}</Status>, byId(t.assignee)?.name, <Status key="s">{t.status}</Status>,
          agent && t.status !== 'Resolved' ? <button key="b" className="button small secondary" onClick={() => resolve(t)}>Resolve</button> : null])} />
    </section>
    {raising && <ModalBox title="Raise an HR query" close={() => setRaising(false)}><form className="form-grid" onSubmit={raise}>
      <label className="full">Subject<input name="subject" required maxLength={100} /></label>
      <label>Category<select name="category"><option>Payroll & tax</option><option>Leave</option><option>Attendance</option><option>Letters</option><option>Profile</option><option>Other</option></select></label>
      <label>Priority<select name="priority"><option>Low</option><option>Medium</option><option>High</option></select></label>
      <label className="full">Details<textarea rows={4} required /></label>
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setRaising(false)}>Cancel</button><button className="button primary">Submit</button></div>
    </form></ModalBox>}
  </>;
}

