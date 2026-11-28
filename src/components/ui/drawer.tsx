'use client';

import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export function Drawer({ title, close, children, footer }: { title: ReactNode; close: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return <>
    <button className="drawer-scrim" aria-label="Close panel" onClick={close} />
    <aside className="drawer" role="dialog" aria-modal="true">
      <div className="drawer-head"><div>{title}</div><button className="icon-button" aria-label="Close panel" onClick={close}><X size={21} /></button></div>
      <div className="drawer-body">{children}</div>
      {footer && <div className="drawer-head" style={{ borderTop: '1px solid var(--line)', borderBottom: 0 }}>{footer}</div>}
    </aside>
  </>;
}
