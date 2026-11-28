'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, ChevronDown, ChevronRight, LogOut, Menu, Search, ShieldCheck, UserRound } from 'lucide-react';
import { groupOf } from '@/config/navigation';
import { roles } from '@/constants/rbac';
import { ThemeSwitch } from '@/components/shared/theme-switch';
import { useCurrentPage } from '@/hooks/use-current-page';
import { useHrms } from '@/providers/hrms-provider';
import type { Role } from '@/types/rbac';

export function Topbar({ onMenu, onSearch, onNotifications }: { onMenu: () => void; onSearch: () => void; onNotifications: () => void }) {
  const { role, setRole, canPreviewRoles, previewing, session, matrix, theme, setTheme, toast, go, signOut } = useHrms();
  const name = session?.user.name ?? '…';
  const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  const page = useCurrentPage();
  const [account, setAccount] = useState(false);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccount(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  function switchRole(next: Role) {
    setRole(next); setAccount(false);
    if (!matrix[next][page.module]?.actions.includes('view')) go('home');
    toast(next === session?.role.name ? 'Back to your own role.' : `Previewing the interface as ${next}.`);
  }

  return <header className="topbar">
    <div className="breadcrumbs">
      <button className="icon-button menu-toggle" aria-label="Open navigation" onClick={onMenu}><Menu size={22} /></button>
      <span>{groupOf(page.id) ?? 'Workspace'}</span><ChevronRight size={14} /><strong>{page.label}</strong>
    </div>
    <div className="topbar-actions">
      <button className="search-button" aria-label="Search workspace" onClick={onSearch}><Search size={18} /><span>Search workspace</span><kbd>Ctrl K</kbd></button>
      <ThemeSwitch value={theme} onChange={setTheme} compact />
      <button className="icon-button bell" aria-label="Notifications" onClick={onNotifications}><Bell size={20} /><i /></button>
      <div className="account">
        <button className="account-button" aria-label="Account menu" aria-expanded={account} onClick={() => setAccount(!account)}>
          <span className="avatar navy">{initials}</span><span className="account-name"><strong>{name}</strong><small>{previewing ? `Previewing ${role}` : role}</small></span><ChevronDown size={15} />
        </button>
        {account && <div className="account-menu wide">
          <Link href="/profile" onClick={() => setAccount(false)}><UserRound size={17} /> My profile</Link>
          <div className="menu-sep" />
          {canPreviewRoles && <>
            <div className="menu-label">Preview as role (display only)</div>
            {roles.map(r => <button key={r.role} className={role === r.role ? 'selected' : ''} onClick={() => switchRole(r.role)}><ShieldCheck size={16} />{r.role}{role === r.role && <Check size={15} />}</button>)}
            <div className="menu-sep" />
          </>}
          <div className="menu-label">Theme</div>
          <div style={{ padding: '2px 6px 6px' }}><ThemeSwitch value={theme} onChange={setTheme} /></div>
          <div className="menu-sep" />
          <button onClick={() => { setAccount(false); void signOut(); }}><LogOut size={17} /> Sign out</button>
        </div>}
      </div>
    </div>
  </header>;
}
