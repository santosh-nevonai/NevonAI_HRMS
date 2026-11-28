import type { ReactNode } from 'react';
import { byId } from '@/constants/hrms-data';

export function Avatar({ id, size }: { id: string; size?: 'sm' | 'lg' }) {
  const person = byId(id);
  return <span className={['avatar', person?.color ?? 'navy', size].filter(Boolean).join(' ')} aria-hidden="true">{person?.initials ?? '?'}</span>;
}
export function Person({ id, sub, size = 'sm' }: { id: string; sub?: ReactNode; size?: 'sm' | 'lg' }) {
  const person = byId(id);
  if (!person) return <span className="muted">—</span>;
  return <span className="person"><Avatar id={id} size={size} /><span><strong>{person.name}</strong><small>{sub ?? person.post}</small></span></span>;
}

const COLORS = ['navy', 'pink', 'blue', 'mint', 'violet', 'amber'] as const;
/** Person chip for API data: initials avatar with a colour derived from the name (stable across renders). */
export function NameTag({ name, sub, size = 'sm' }: { name: string; sub?: ReactNode; size?: 'sm' | 'lg' }) {
  const initials = name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();
  const color = COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return <span className="person"><span className={`avatar ${color} ${size}`} aria-hidden="true">{initials}</span><span><strong>{name}</strong>{sub && <small>{sub}</small>}</span></span>;
}
