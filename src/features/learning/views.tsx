'use client';

import { useState } from 'react';
import { BadgeCheck, BookOpen, CalendarDays, Check, GraduationCap, LineChart, Plus, Upload, Users } from 'lucide-react';
import { certifications, courses, trainingFeedback, trainings as trainingSeed } from '@/constants/hrms-data';
import { shortDate } from '@/lib/utils';
import { BarChart, CardHead, ChartCard, DataTable, Progress, Stats, Status } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { Person } from '@/components/shared/person';
import { useHrms } from '@/providers/hrms-provider';
import { useCurrentPage } from '@/hooks/use-current-page';

/* ═════════════ Learning & development ═════════════ */
export function Training() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [list, setList] = useState(trainingSeed);
  const [nominated, setNominated] = useState<Set<string>>(new Set(['TR-61']));
  function nominate(id: string) {
    if (nominated.has(id)) return;
    setNominated(n => new Set(n).add(id)); setList(l => l.map(t => t.id === id ? { ...t, nominated: t.nominated + 1 } : t)); toast('Nomination sent to your manager for approval.');
  }
  return <>
    <PageHeading page={page} actions={can('learning', 'create') && <button className="button primary" onClick={() => toast('Session scheduling is simulated.')}><Plus size={17} /> Schedule session</button>} />
    <div className="two-grid even" style={{ marginTop: 0 }}>{list.map(t => <section className="card" key={t.id}>
      <CardHead title={t.title} icon={CalendarDays} subtitle={`${shortDate(t.date)} · ${t.mode} · ${t.trainer}`} action={t.mandatory && <Status tone="bad">Mandatory</Status>} />
      <div className="card-body" style={{ display: 'grid', gap: 10 }}>
        <div><div className="card-bottom small muted"><span>Seats</span><span>{t.nominated} / {t.seats}</span></div><Progress value={t.nominated / t.seats * 100} tone={t.nominated >= t.seats ? 'warn' : undefined} label="Seats filled" /></div>
        <div className="button-row">
          <button className="button small secondary" disabled={nominated.has(t.id) || t.nominated >= t.seats} onClick={() => nominate(t.id)}>{nominated.has(t.id) ? <><Check size={14} /> Nominated</> : t.nominated >= t.seats ? 'Waitlist only' : 'Nominate myself'}</button>
          {can('learning', 'create') && <button className="button small ghost" onClick={() => toast('Team nominations opened.')}><Users size={14} /> Nominate team</button>}
        </div>
      </div></section>)}</div>
  </>;
}

export function Courses() {
  const page = useCurrentPage();
  const { toast } = useHrms();
  const [level, setLevel] = useState('');
  return <>
    <PageHeading page={page} actions={<select aria-label="Level" value={level} onChange={e => setLevel(e.target.value)}><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>} />
    <div className="three-grid" style={{ marginTop: 0 }}>{courses.filter(c => !level || c.level === level).map(c => <section className="card" key={c.title}>
      <CardHead title={c.title} icon={BookOpen} subtitle={`${c.kind} · ${c.length}`} />
      <div className="card-body" style={{ display: 'grid', gap: 10 }}>
        <div className="chips"><span className="chip">{c.level}</span><span className="chip"><Users size={12} />{c.enrolled} enrolled</span></div>
        {c.progress > 0 && <Progress value={c.progress} tone={c.progress === 100 ? 'ok' : undefined} label="Your progress" />}
        <button className="button small secondary" onClick={() => toast(c.progress === 100 ? 'Certificate downloaded.' : `Opening “${c.title}”.`)}>{c.progress === 100 ? 'Download certificate' : c.progress ? 'Continue' : 'Start course'}</button>
      </div></section>)}</div>
  </>;
}

export function Certifications() {
  const page = useCurrentPage();
  const { toast } = useHrms();
  const status = (exp: string) => !exp ? 'No expiry' : exp < '2026-11-27' ? 'Expired' : exp < '2027-01-31' ? 'Due for renewal' : 'Valid';
  return <>
    <PageHeading page={page} actions={<button className="button primary" onClick={() => toast('Certificate upload is simulated.')}><Upload size={17} /> Add certificate</button>} />
    <section className="card"><CardHead title="Certificates" icon={BadgeCheck} />
      <DataTable head={['Employee', 'Certification', 'Issuer', 'Issued', 'Expires', 'Status']}
        rows={certifications.map(c => [<Person key="p" id={c.employeeId} />, <strong key="n">{c.name}</strong>, c.issuer, shortDate(c.issued), shortDate(c.expires), <Status key="s" tone={status(c.expires) === 'Valid' || status(c.expires) === 'No expiry' ? 'ok' : 'warn'}>{status(c.expires)}</Status>])} />
    </section>
  </>;
}

export function Effectiveness() {
  const page = useCurrentPage();
  const post = [{ key: 'post', label: 'Post-assessment', color: 'var(--series-1)' }];
  return <>
    <PageHeading page={page} />
    <Stats items={[{ label: 'Responses', value: trainingFeedback.reduce((n, t) => n + t.responses, 0), icon: GraduationCap }, { label: 'Avg. rating', value: (trainingFeedback.reduce((n, t) => n + t.rating, 0) / trainingFeedback.length).toFixed(1) + ' / 5' }, { label: 'Avg. score uplift', value: '+' + Math.round(trainingFeedback.reduce((n, t) => n + t.postScore - t.preScore, 0) / trainingFeedback.length) + ' pts', trend: 'up', hint: 'Post vs pre assessment' }]} />
    <div className="two-grid even" style={{ marginTop: 0 }}>
      <ChartCard title="Assessment score after training" icon={LineChart} subtitle="Average post-assessment score, out of 100" table={{ head: ['Programme', 'Pre', 'Post'], rows: trainingFeedback.map(t => [t.title, t.preScore, t.postScore]), numeric: [1, 2] }} legend={post}>
        <BarChart data={trainingFeedback.map(t => ({ label: t.title.split(' ').slice(0, 2).join(' '), values: { post: t.postScore } }))} series={post} format={v => String(Math.round(v))} />
      </ChartCard>
      <section className="card"><CardHead title="Programme feedback" icon={GraduationCap} />
        <DataTable head={['Programme', 'Responses', 'Rating', 'Applied on job']} numeric={[1, 2]} rows={trainingFeedback.map(t => [t.title, t.responses, t.rating.toFixed(1), <Progress key="a" value={t.applied} label="Applied on job" />])} />
      </section>
    </div>
  </>;
}

