'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { CakeSlice, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Mail, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { PageHeading } from '@/components/layout/page-heading';
import { LoadState } from '@/components/shared/load-state';
import { CardHead, Empty, ModalBox } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, errorMessage } from '@/lib/api-client';
import { dateText } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { Birthday, DirectoryPage, Holiday, HolidayList, HolidaySaved } from '@/types/company';
import type { AvatarColor } from '@/types/hrms';

const COLORS: AvatarColor[] = ['navy', 'blue', 'violet', 'pink', 'amber', 'mint'];
const colorFor = (id: string) => COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
const initials = (name: string) => name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

/* ═════════════ Organizations: colleague directory and birthdays ═════════════ */
export function Directory() {
  const page = useCurrentPage();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [pageNo, setPageNo] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setTerm(search.trim()); setPageNo(1); }, 250); return () => clearTimeout(t); }, [search]);
  const qs = new URLSearchParams({ page: String(pageNo), ...(term ? { search: term } : {}), ...(department ? { department } : {}), ...(location ? { location } : {}) });
  const list = useApi<DirectoryPage>(`/api/directory?${qs}`);
  const birthdays = useApi<{ data: Birthday[] }>('/api/birthdays?upcoming=30');
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return <>
    <PageHeading page={page} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="Employee directory" icon={Users} subtitle={d ? `${d.total} ${d.total === 1 ? 'person' : 'people'}` : undefined} />
        <div className="card-body">
          <div className="filters">
            <label className="input-search"><Search size={18} /><input aria-label="Find colleagues" placeholder="Search by name, email, team or role" value={search} onChange={e => setSearch(e.target.value)} /></label>
            <select aria-label="Filter by department" value={department} onChange={e => { setDepartment(e.target.value); setPageNo(1); }}><option value="">All departments</option>{d?.filters.departments.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <select aria-label="Filter by location" value={location} onChange={e => { setLocation(e.target.value); setPageNo(1); }}><option value="">All locations</option>{d?.filters.locations.map(l => <option key={l}>{l}</option>)}</select>
          </div>
          {!d ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} />
            : d.data.length ? <div className="directory">{d.data.map(p => <article key={p.id}>
              <span className={'avatar ' + colorFor(p.id)}>{initials(p.name)}</span>
              <div style={{ minWidth: 0 }}><strong>{p.name}</strong><small>{p.designation}</small><small>{p.subDepartment ? `${p.department} · ${p.subDepartment}` : p.department}{p.location ? ` · ${p.location}` : ''}</small>
                <small><a className="text-button" href={`mailto:${p.workEmail}`}><Mail size={13} /> {p.workEmail}</a></small></div>
            </article>)}</div>
              : <Empty icon={Users}>No colleagues match those filters.</Empty>}
          {d && pages > 1 && <div className="button-row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
            <span className="muted small">Page {d.page} of {pages}</span>
            <button className="button small secondary" disabled={d.page <= 1} onClick={() => setPageNo(n => n - 1)}>Previous</button>
            <button className="button small secondary" disabled={d.page >= pages} onClick={() => setPageNo(n => n + 1)}>Next</button>
          </div>}
        </div>
      </section>
      <section className="card"><CardHead title="Birthdays" icon={CakeSlice} subtitle="Next 30 days" />
        {birthdays.data ? (birthdays.data.data.length ? <div className="list">{birthdays.data.data.map(b => <div className="list-row" key={b.id}>
          <span className={'avatar ' + colorFor(b.id)}>{initials(b.name)}</span>
          <div><strong>{b.name}</strong><small>{b.designation} · {b.department}</small></div>
          <span className="push chip">{b.today ? 'Today 🎂' : dateText(b.date, { day: 'numeric', month: 'short' })}</span>
        </div>)}</div> : <div className="card-body"><Empty icon={CakeSlice}>No birthdays in the next 30 days.</Empty></div>)
          : <LoadState loading={birthdays.loading} error={birthdays.error} onRetry={birthdays.reload} />}
        <div className="card-body muted small">People can hide their birthday from this list in My profile.</div>
      </section>
    </div>
  </>;
}

/* ═════════════ Holiday calendar ═════════════ */
type Editing = Holiday | 'new' | null;

export function Holidays() {
  const page = useCurrentPage();
  const { can, scope, toast } = useHrms();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(new Date().getMonth());
  const [location, setLocation] = useState('');
  const list = useApi<HolidayList>(`/api/holidays?year=${year}${location ? `&location=${encodeURIComponent(location)}` : ''}`);
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editable = can('time', 'edit') && scope('time') === 'Organization';
  const today = list.data?.today ?? '';
  const byDate = useMemo(() => {
    const map = new Map<string, Holiday[]>();
    for (const h of list.data?.data ?? []) map.set(h.date, [...(map.get(h.date) ?? []), h]);
    return map;
  }, [list.data]);

  function switchMonth(offset: number) {
    const next = new Date(year, month + offset, 1);
    setMonth(next.getMonth());
    if (next.getFullYear() !== year) setYear(next.getFullYear());
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }
  const affectedNote = (n: number) => (n ? ` ${n} leave ${n === 1 ? 'request spans' : 'requests span'} this date; ${n === 1 ? 'its' : 'their'} day count was worked out before this change.` : '');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { date: String(f.get('date')), name: String(f.get('name')), location: String(f.get('location') || '') || null, optional: f.get('optional') === 'on' };
    void run(async () => {
      const saved = editing === 'new'
        ? await api<HolidaySaved>('/api/holidays', { body })
        : await api<HolidaySaved>(`/api/holidays/${(editing as Holiday).id}`, { method: 'PATCH', body });
      toast(`${saved.name} saved for ${dateText(saved.date)}.${affectedNote(saved.affectedLeaveRequests)}`);
      setEditing(null);
      const y = Number(saved.date.slice(0, 4));
      if (y !== year) setYear(y); else list.reload();
    });
  }
  function remove(h: Holiday) {
    if (!window.confirm(`Remove ${h.name} on ${dateText(h.date)}${h.location ? ` for ${h.location}` : ''}?`)) return;
    void run(async () => {
      const r = await api<{ affectedLeaveRequests: number }>(`/api/holidays/${h.id}`, { method: 'DELETE' });
      toast(`${h.name} removed.${affectedNote(r.affectedLeaveRequests)}`); list.reload();
    });
  }

  const current = editing && editing !== 'new' ? editing : null;
  const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, month, 1));
  const holidays = list.data?.data ?? [];
  const hasOptional = holidays.some(h => h.optional);

  return <>
    <PageHeading page={page} actions={<>
      <select aria-label="Location" value={location} onChange={e => setLocation(e.target.value)}>
        <option value="">All locations</option>{list.data?.locations.map(l => <option key={l}>{l}</option>)}
      </select>
      {editable && <button className="button primary" onClick={() => { setError(''); setEditing('new'); }}><Plus size={17} /> Add holiday</button>}
    </>} />
    {error && !editing && <p className="note warn" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
    <div className="two-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title={monthLabel} icon={CalendarDays}
        action={<div className="calendar-buttons"><button className="icon-button" aria-label="Previous month" onClick={() => switchMonth(-1)}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Next month" onClick={() => switchMonth(1)}><ChevronRight size={18} /></button></div>} />
        <div className="card-body calendar">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <b key={d}>{d}</b>)}
          {Array.from({ length: new Date(year, month, 1).getDay() }, (_, i) => <span key={'blank' + i} />)}
          {Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => {
            const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
            const hs = byDate.get(date) ?? [];
            const off = hs.some(h => !h.optional);
            const label = hs.map(h => `${h.name}${h.location ? ` (${h.location})` : ''}${h.optional ? ' · optional' : ''}`).join(', ');
            return <span key={date} className={off ? 'holiday-date' : hs.length ? 'holiday-date optional' : date === today ? 'today-date' : ''} title={label || undefined} aria-label={label ? `${i + 1}: ${label}` : undefined}>{i + 1}</span>;
          })}
        </div>
        <div className="card-body muted small" style={{ paddingTop: 0 }}>
          {hasOptional
            ? 'Filled dates are days off; outlined dates are optional holidays you can choose to take as leave.'
            : 'Filled dates are company holidays (days off).'}
        </div>
      </section>
      <section className="card"><CardHead title={`Holidays in ${year}`} icon={CalendarRange} subtitle={location ? `Company-wide and ${location}` : 'All locations'}
        action={<div className="calendar-buttons"><button className="icon-button" aria-label="Previous year" onClick={() => setYear(y => y - 1)}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Next year" onClick={() => setYear(y => y + 1)}><ChevronRight size={18} /></button></div>} />
        {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} />
          : holidays.length ? <div className="list">{holidays.map(h => <div className="list-row" key={h.id} style={h.date < today ? { opacity: 0.62 } : undefined}>
            <span className="tile-icon"><CalendarDays size={18} /></span>
            <div><strong>{h.name}</strong><small>{dateText(h.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</small>
              <div className="chips" style={{ marginTop: 5 }}><span className="chip">{h.location ?? 'All locations'}</span>{h.optional && <span className="chip">Optional</span>}</div></div>
            {editable && h.date >= today && <span className="push button-row">
              <button className="button small ghost" aria-label={`Edit ${h.name}`} onClick={() => { setError(''); setEditing(h); }}><Pencil size={14} /></button>
              <button className="button small ghost" aria-label={`Remove ${h.name}`} disabled={busy} onClick={() => remove(h)}><Trash2 size={14} /></button>
            </span>}
          </div>)}</div> : <div className="card-body"><Empty icon={CalendarRange}>No holidays listed for {year}.</Empty></div>}
      </section>
    </div>
    {editing && <ModalBox title={current ? `Edit ${current.name}` : 'Add a holiday'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label>Date<input name="date" type="date" required min={today} defaultValue={current?.date ?? ''} /></label>
        <label>Name<input name="name" required minLength={2} maxLength={120} defaultValue={current?.name ?? ''} /></label>
        <label>Applies to<select name="location" defaultValue={current?.location ?? ''}><option value="">All locations</option>{list.data?.locations.map(l => <option key={l}>{l}</option>)}</select></label>
        <label className="radio-row" style={{ alignSelf: 'end' }}><input name="optional" type="checkbox" className="check" defaultChecked={current?.optional ?? false} /> Optional holiday (not a day off unless taken as leave)</label>
        <p className="muted small full">Past holidays are locked: they’ve already been used in attendance, leave and pay.</p>
        {error && <p className="note warn full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save holiday'}</button></div>
      </form>
    </ModalBox>}
  </>;
}
