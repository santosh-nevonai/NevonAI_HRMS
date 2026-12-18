'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, CircleHelp } from 'lucide-react';
import { groups, homePage, pathFor } from '@/config/navigation';
import type { NavPage } from '@/config/navigation';
import { useApi } from '@/hooks/use-api';
import { Logo } from '@/components/shared/logo';
import { useCurrentPage } from '@/hooks/use-current-page';
import { useHrms } from '@/providers/hrms-provider';

export function Sidebar({ open, onNavigate, onHelp }: { open: boolean; onNavigate: () => void; onHelp: () => void }) {
  const { can, role } = useHrms();
  const current = useCurrentPage();
  const activeGroup = groups.find(g => g.pages.some(p => p.id === current.id))?.label;
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(['Me', ...(activeGroup ? [activeGroup] : [])]));
  const isApprover = can('time', 'approve') || can('payroll', 'approve');
  const inbox = useApi<{ counts: { pending: number; escalated: number } }>(isApprover ? '/api/approvals?queue=escalated' : null);
  const pending = (inbox.data?.counts.pending ?? 0) + (inbox.data?.counts.escalated ?? 0);
  const visibleGroups = groups.map(g => ({ ...g, pages: g.pages.filter(p => can(p.module, 'view')) })).filter(g => g.pages.length);
  // Keep the group of the active page expanded after navigation.
  if (activeGroup && !openGroups.has(activeGroup)) setOpenGroups(new Set(openGroups).add(activeGroup));

  const item = (p: NavPage) => <Link key={p.id} href={pathFor(p.id)} className={'nav-item ' + (current.id === p.id ? 'active' : '')} aria-current={current.id === p.id ? 'page' : undefined} onClick={onNavigate}>
    <p.icon size={18} />{p.label}
    {p.id === 'approvals' && pending > 0 && <span className="chip nav-badge">{pending}</span>}
  </Link>;

  return <aside className={'sidebar ' + (open ? 'visible' : '')}>
    <Link className="brand" aria-label="NevonAI home" href="/dashboard" onClick={onNavigate}><Logo priority /></Link>
    <div className="product-name"><span>HR workspace</span><small title={`Viewing as ${role}`}>{role}</small></div>
    <nav aria-label="Sidebar">
      {item(homePage)}
      {visibleGroups.map(g => {
        const isOpen = openGroups.has(g.label);
        return <div key={g.label}>
          {g.label === 'Workforce' && <div className="nav-divider" />}
          <button className={'nav-item nav-parent' + (g.label === activeGroup ? ' has-active' : '')} aria-expanded={isOpen}
            onClick={() => setOpenGroups(o => { const n = new Set(o); if (n.has(g.label)) n.delete(g.label); else n.add(g.label); return n; })}>
            <g.icon size={18} />{g.label}<ChevronDown size={15} className={isOpen ? '' : 'closed'} />
          </button>
          {isOpen && <div className="nav-children">{g.pages.map(item)}</div>}
        </div>;
      })}
    </nav>
    <div className="sidebar-bottom"><button className="nav-item" onClick={onHelp}><CircleHelp size={18} /> Help center</button><div className="demo-label"><span /> {process.env.NEXT_PUBLIC_APP_NAME ?? 'NevonAI HRMS'}</div></div>
  </aside>;
}
