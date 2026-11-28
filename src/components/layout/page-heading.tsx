import type { ReactNode } from 'react';
import type { NavPage } from '@/config/navigation';

export function PageHeading({ page, actions, kicker }: { page: NavPage; actions?: ReactNode; kicker?: ReactNode }) {
  return <div className="page-heading">
    <div>{kicker && <span className="page-kicker">{kicker}</span>}<h1>{page.label}</h1><p>{page.description}</p></div>
    {actions && <div className="button-row no-print">{actions}</div>}
  </div>;
}
