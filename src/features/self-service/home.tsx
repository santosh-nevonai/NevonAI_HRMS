'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Cake, CalendarDays, CalendarRange, Check, ChevronRight, ClipboardCheck, Clock3, LogIn, LogOut, MapPin, Megaphone, Plus, Snowflake, Sparkles, Timer } from 'lucide-react';
import { LeaveRequestForm } from '@/components/forms';
import { LoadState } from '@/components/shared/load-state';
import { CardHead, ModalBox } from '@/components/ui';
import { announcements } from '@/constants/demo-data';
import { useApi } from '@/hooks/use-api';
import { useNow } from '@/hooks/use-now';
import { dateText, minutesText, timeText } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { Dashboard } from '@/types/me';
import { placeText, useClock } from './use-attendance';

const link = (href: string, label: string) => <Link className="text-button" href={href}>{label}<ChevronRight size={15} /></Link>;
const initials = (name: string) => name.split(' ').map(p => p[0]).join('').slice(0, 2);
const AVATAR_COLORS = ['pink', 'blue', 'mint', 'violet', 'amber', 'navy'];

export function Home() {
  const { can, demoState, setDemoState, toast, session } = useHrms();
  const now = useNow();
  const dash = useApi<Dashboard>('/api/me/dashboard');
  const d = dash.data;
  const { clock, busy } = useClock(Boolean(d?.attendance.clockedIn), dash.reload);
  const [modal, setModal] = useState<'leave' | 'birthday' | null>(null);
  const firstName = (session?.user.name ?? '').split(' ')[0];

  // Birthday wishes stay a browser-only demo until the Engagement module (Phase 3).
  const wished = (name: string) => demoState.wishes.includes(name);
  function wish(name: string) {
    if (wished(name)) return;
    setDemoState(cur => ({ ...cur, wishes: [...cur.wishes, name] }));
    toast(`Birthday wish saved for ${name.split(' ')[0]}.`);
  }

  const balances = d?.leave.balances ?? [];
  const total = d?.leave.totalAvailable ?? 0;
  const ringStops = balances.map((type, i) => {
    const before = balances.slice(0, i).reduce((sum, t) => sum + Math.max(0, t.available), 0);
    return `${type.color} ${before / total * 100}% ${(before + Math.max(0, type.available)) / total * 100}%`;
  });
  const current = d?.attendance.current;
  const week = d?.attendance.lastWeek;
  const birthday = d?.birthdays[0];
  const nextBirthday = d?.birthdays[1];

  return <>
    <section className="hero">
      <div className="hero-art" aria-hidden="true"><span /><span /><span /></div>
      <div className="hero-copy"><span className="hero-label"><CalendarDays size={15} /> {d ? dateText(d.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Today'}</span><h1>Welcome back{firstName ? `, ${firstName}` : ''}<span>.</span></h1><p>Here’s your attendance, leave balance, and what’s coming up at NevonAI.</p></div>
      <div className="button-row">
        {can('time', 'approve') && d && <Link className="button hero-action" href="/approvals"><ClipboardCheck size={18} /> {d.pendingApprovals} approval{d.pendingApprovals === 1 ? '' : 's'}</Link>}
        <button className="button hero-action" onClick={() => setModal('leave')} disabled={!d}><Plus size={19} /> Apply for leave</button>
      </div>
    </section>
    {!d ? <section className="card mt"><LoadState loading={dash.loading} error={dash.error} onRetry={dash.reload} /></section> : <>
      <div className="three-grid">
        <section className="card attendance-card">
          <CardHead title="Web attendance" icon={Timer} action={<span className={'status ' + (d.attendance.clockedIn ? 'online' : '')}><i />{d.attendance.clockedIn ? 'Clocked in' : 'Clocked out'}</span>} />
          <div className="card-body attendance-body"><div className="clock-readout">{now ? timeText(now) : '—'}</div><div className="muted">India Standard Time (IST)</div>
            <div className="attendance-line"><div><small>Clock-in</small><strong>{current ? timeText(Date.parse(current.clockIn)) : '—'}</strong></div><div><small>Clock-out</small><strong>{current?.clockOut ? timeText(Date.parse(current.clockOut)) : '—'}</strong></div></div>
            <div className="card-bottom"><button className="button primary" onClick={clock} disabled={busy}>{d.attendance.clockedIn ? <LogOut size={17} /> : <LogIn size={17} />} {busy ? 'Recording…' : d.attendance.clockedIn ? 'Clock out' : 'Clock in'}</button>{link('/attendance', 'View log')}</div>
            {current && <div className="geo"><MapPin size={13} />{placeText(current)}</div>}
          </div>
        </section>
        <section className="card leave-card">
          <CardHead title="Leave balance" icon={CalendarRange} action={link('/leaves', 'View leave')} />
          <div className="card-body leave-body">
            <div className="ring" role="img" aria-label={`${total} available days. ${balances.map(t => `${t.name}: ${t.available}`).join(', ')}`} style={{ background: total > 0 ? `conic-gradient(${ringStops.join(',')})` : 'var(--grid)' }}><div><strong>{total}</strong><small>Days left</small></div></div>
            <ul className="legend">{balances.map(type => <li key={type.code}><span className="legend-dot" style={{ background: type.color }} /><span>{type.name}</span><strong>{type.available}</strong></li>)}</ul>
          </div>
        </section>
        <section className="card hours-card">
          <CardHead title="Average work hours" icon={Clock3} />
          <div className="card-body hours-body"><div className="hours-title"><strong>{minutesText(week?.averageMinutes ?? 0)}</strong><span>{week ? `${dateText(week.from, { day: 'numeric', month: 'short' })} – ${dateText(week.to, { day: 'numeric', month: 'short' })}` : ''}</span></div><p className="muted">Per working day last week</p>
            <div className="bars" aria-label="Hours worked by day">{week?.days.map(day => <div className="bar-item" key={day.date}><div className="bar-slot"><div className="bar" tabIndex={0} aria-label={`${dateText(day.date, { weekday: 'short' })} ${minutesText(day.minutes)}`} style={{ height: `${Math.min(100, day.minutes / 600 * 100)}%` }}><span>{minutesText(day.minutes)}</span></div></div><small>{dateText(day.date, { weekday: 'short' })}</small></div>)}</div>
          </div>
        </section>
      </div>
      <div className="two-grid">
        <section className="card birthday-card"><CardHead title="Birthdays" icon={Cake} action={d.birthdays.length > 0 && <button className="text-button" onClick={() => setModal('birthday')}>View upcoming<ChevronRight size={15} /></button>} />
          {birthday ? <>
            <div className="card-body birthday-body"><div className="birthday-person"><span className="avatar pink">{initials(birthday.name)}</span><div><strong>{birthday.name}</strong><small>{birthday.department}</small></div><span className="birthday-today"><Sparkles size={13} /> {birthday.today ? 'Today' : dateText(birthday.date, { day: 'numeric', month: 'short' })}</span></div>
              {birthday.today && <button className="button secondary" onClick={() => wish(birthday.name)} disabled={wished(birthday.name)}>{wished(birthday.name) ? <Check size={16} /> : <Cake size={16} />} {wished(birthday.name) ? 'Wish saved' : 'Send a wish'}</button>}</div>
            {nextBirthday && <div className="birthday-next"><span>Next birthday</span><strong>{nextBirthday.name} · {dateText(nextBirthday.date, { day: 'numeric', month: 'short' })}</strong></div>}
          </> : <div className="card-body muted">No birthdays in the next 30 days.</div>}
        </section>
        <section className="holiday-banner"><div className="holiday-art" aria-hidden="true"><Snowflake className="flake-large" strokeWidth={1.05} /><Snowflake className="flake-small" strokeWidth={1.15} /><span /><span /></div>
          <div className="holiday-main"><span className="holiday-kicker"><CalendarDays size={16} /> Upcoming holiday</span>
            {d.nextHoliday ? <><h2>{d.nextHoliday.name}</h2><p>{dateText(d.nextHoliday.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></> : <h2>None scheduled</h2>}
            <Link className="button holiday-button" href="/holidays">View holiday calendar<ChevronRight size={16} /></Link></div></section>
      </div>
    </>}
    {/* Phase 3 (Engagement): announcements hidden for the Phase 1 deployment.
    <section className="card announcements"><CardHead title="Company announcements" icon={Megaphone} action={link('/announcements', 'View all')} />
      <div className="announcement-grid">{announcements.map(a => <Link key={a.title} href="/announcements"><div><small>{a.date} · {a.team}</small><strong>{a.title}</strong></div><ArrowUpRight size={17} /></Link>)}</div>
    </section>
    */}

    {modal === 'leave' && <ModalBox title="Apply for leave" close={() => setModal(null)}><LeaveRequestForm balances={balances} onDone={sent => { setModal(null); if (sent) dash.reload(); }} /></ModalBox>}
    {modal === 'birthday' && <ModalBox title="Upcoming birthdays" close={() => setModal(null)}><div className="list">{d?.birthdays.map((p, i) => <div className="list-row" key={p.id}><span className={'avatar ' + AVATAR_COLORS[i % AVATAR_COLORS.length]}>{initials(p.name)}</span><div><strong>{p.name}</strong><small>{p.today ? 'Today' : dateText(p.date, { day: 'numeric', month: 'short' })} · {p.department}</small></div>{p.today && <button className="button secondary" disabled={wished(p.name)} onClick={() => wish(p.name)}>{wished(p.name) ? 'Wish saved' : 'Send a wish'}</button>}</div>)}</div></ModalBox>}
  </>;
}
