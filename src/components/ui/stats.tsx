import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type StatItem = { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; trend?: 'up' | 'down' };
export function Stats({ items }: { items: StatItem[] }) {
  const cls = items.length >= 5 ? 'five' : items.length === 4 ? 'four' : '';
  return <div className={'simple-stats ' + cls}>{items.map(({ label, value, hint, icon: Icon, trend }) =>
    <div className="card" key={label}><span>{Icon && <Icon size={16} />}{label}</span><strong>{value}</strong>{hint && <small className={trend ? 'trend-' + trend : undefined}>{hint}</small>}</div>)}
  </div>;
}
