'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, Search, UserRound } from 'lucide-react';
import { groupOf } from '@/config/navigation';
import { ThemeSwitch } from '@/components/shared/theme-switch';
import { useCurrentPage } from '@/hooks/use-current-page';
import { useHrms } from '@/providers/hrms-provider';

export function Topbar({ onMenu, onSearch, onNotifications, unreadCount = 0 }: { onMenu: () => void; onSearch: () => void; onNotifications: () => void; unreadCount?: number }) {
  const { session, theme, setTheme, signOut } = useHrms();
  const name = session?.user.name ?? '…';
  const designation = session?.employee?.designation ?? '';
  const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  const page = useCurrentPage();
  const [account, setAccount] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccount(false); };
    const onClick = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccount(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onClick); };
  }, []);

  return <header className="topbar">
    <div className="breadcrumbs">
      <button className="icon-button menu-toggle" aria-label="Open navigation" onClick={onMenu}><Menu size={22} /></button>
      <span>{groupOf(page.id) ?? 'Workspace'}</span><ChevronRight size={14} /><strong>{page.label}</strong>
    </div>
    <div className="topbar-actions">
      <button className="search-button" aria-label="Search workspace" onClick={onSearch}><Search size={18} /><span>Search workspace</span><kbd>Ctrl K</kbd></button>
      <ThemeSwitch value={theme} onChange={setTheme} compact />
      <button className="icon-button bell" aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'} onClick={onNotifications}><Bell size={20} />{unreadCount > 0 && <i />}</button>
      <div className="account" ref={accountRef}>
        <button className="account-button" aria-label="Account menu" aria-expanded={account} onClick={() => setAccount(!account)}>
          <span className="avatar navy">{initials}</span><span className="account-name"><strong>{name}</strong><small>{designation}</small></span><ChevronDown size={15} />
        </button>
        {account && <div className="account-menu wide">
          <Link href="/profile" onClick={() => setAccount(false)}><UserRound size={17} /> My profile</Link>
          <div className="menu-sep" />
          <div className="menu-label">Theme</div>
          <div style={{ padding: '2px 6px 6px' }}><ThemeSwitch value={theme} onChange={setTheme} /></div>
          <div className="menu-sep" />
          <button onClick={() => { setAccount(false); void signOut(); }}><LogOut size={17} /> Sign out</button>
        </div>}
      </div>
    </div>
  </header>;
}
