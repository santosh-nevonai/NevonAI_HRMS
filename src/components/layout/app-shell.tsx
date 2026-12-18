'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, ClipboardCheck, Lock, Megaphone, Search, X } from 'lucide-react';
import { allPages, groupOf, pathFor } from '@/config/navigation';
import { announcements } from '@/constants/demo-data';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api-client';
import { ModalBox } from '@/components/ui';
import { useCurrentPage } from '@/hooks/use-current-page';
import { useHrms } from '@/providers/hrms-provider';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

type Panel = 'search' | 'notifications' | 'help' | null;

/** Dashboard chrome: sidebar, top bar, global search/notifications/help, access guard and toasts. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { can, role, previewing, session, sessionStatus, toastMessage, toast, signOut } = useHrms();
  const page = useCurrentPage();
  const [panel, setPanel] = useState<Panel>(null);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const notes = useApi<{ data: { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }[]; unread: number }>(session ? '/api/notifications' : null);
  const allowed = can(page.module, 'view');

  useEffect(() => {
    if (panel === 'search') requestAnimationFrame(() => searchRef.current?.focus());
  }, [panel]);

  // The proxy only checks that a cookie exists; if the server says the session is gone, clear it and sign in again.
  useEffect(() => {
    if (sessionStatus !== 'signed-out') return;
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    void fetch('/api/auth/logout', { method: 'POST' }).finally(() => router.replace(`/login?next=${next}`));
  }, [sessionStatus, router]);

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setQuery(''); setPanel('search'); }
      else if (event.key === 'Escape') setMobile(false);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);

  const openPanel = (next: Panel) => { setQuery(''); setPanel(next); };
  const navigate = (href: string) => { setPanel(null); router.push(href); };
  const results = allPages.filter(p => can(p.module, 'view') && `${p.label} ${p.description}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <div className="shell">
    {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <Sidebar open={mobile} onNavigate={() => setMobile(false)} onHelp={() => openPanel('help')} />
    <div className="app-main">
      <Topbar onMenu={() => setMobile(true)} onSearch={() => openPanel('search')} onNotifications={() => { openPanel('notifications'); notes.reload(); }} unreadCount={notes.data?.unread ?? 0} />
      <main className="content">
        {previewing && <p className="note no-print" style={{ marginBottom: 14 }}><Lock size={16} />Previewing the interface as {role}. This changes what you see only; the server still applies your own role ({session?.role.name}).</p>}
        {sessionStatus === 'loading' ? <div className="page-loading" role="status"><span className="spinner" aria-hidden="true" />Loading your workspace…</div> : allowed ? children : <section className="card"><div className="empty"><Lock size={34} />
          <h2>You don’t have access to {page.label}</h2>
          <p>Your role ({role}) doesn’t include the {page.module} module. Ask a Super Admin to update your permissions.</p>
          <button className="button primary" onClick={() => router.push('/dashboard')}>Go to Home</button>
        </div></section>}
        <footer><span>NevonAI HRMS</span><span>{session ? `Signed in as ${session.user.email} · ${session.role.name}` : ''}</span></footer>
      </main>
    </div>

    {panel && <ModalBox title={{ search: 'Search workspace', notifications: 'Notifications', help: 'Help center' }[panel]} close={() => setPanel(null)}>
      {panel === 'search' && <>
        <label className="input-search"><Search size={18} /><input ref={searchRef} autoFocus aria-label="Search pages" value={query} placeholder="Search pages and modules" onChange={event => setQuery(event.target.value)} /></label>
        <div className="modal-list">
          {results.map(p => <button key={p.id} onClick={() => navigate(pathFor(p.id))}><p.icon size={17} />{p.label}<small>{groupOf(p.id) ?? ''}</small><ChevronRight size={16} /></button>)}
          {!results.length && <p className="muted">No matching pages.</p>}
        </div>
      </>}
      {panel === 'notifications' && <div className="modal-list">
        {notes.data?.data.map(n => <button key={n.id} onClick={() => { void api(`/api/notifications/${n.id}`, { method: 'PATCH' }).catch(() => undefined); if (n.link) navigate(n.link); }} style={n.readAt ? { opacity: 0.7 } : undefined}>
          <ClipboardCheck size={17} /><span style={{ display: 'grid', gap: 2 }}><span>{n.title}</span>{n.body && <small style={{ marginLeft: 0 }}>{n.body}</small>}</span><ChevronRight size={16} /></button>)}
        {notes.data && !notes.data.data.length && <p className="muted">No notifications yet.</p>}
        {!notes.data && notes.loading && <p className="muted">Loading…</p>}
        {/* Phase 3 (Engagement): announcements hidden for the Phase 1 deployment.
        {announcements.map(a => <button key={a.title} onClick={() => navigate('/announcements')}><Megaphone size={17} />{a.title}<ChevronRight size={16} /></button>)}
        */}
      </div>}
      {panel === 'help' && <div className="help">
        <p>What you can see and do depends on your role. Super Admins can preview the interface as another role from the account menu; the server always applies your real permissions.</p>
        <p>Switch between Light, Dark and System themes from the top bar. System follows your device setting.</p>
        <button className="button secondary" onClick={() => { setPanel(null); void signOut(); }}>Sign out</button>
      </div>}
    </ModalBox>}

    {toastMessage && <div className="toast" role="status"><Check size={19} />{toastMessage}<button className="icon-button" onClick={() => toast('')} aria-label="Dismiss message"><X size={17} /></button></div>}
  </div>;
}
