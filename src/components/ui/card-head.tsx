import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function CardHead({ title, icon: Icon, action, subtitle }: { title: string; icon: LucideIcon; action?: ReactNode; subtitle?: ReactNode }) {
  return <header className="card-head"><div className="card-title"><span className="tile-icon"><Icon size={18} /></span><div><h2>{title}</h2>{subtitle && <small>{subtitle}</small>}</div></div>{action}</header>;
}
