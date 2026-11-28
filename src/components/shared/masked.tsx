'use client';

import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { useHrms } from '@/providers/hrms-provider';
import type { Action, ModuleKey, SensitiveField } from '@/types/rbac';

/** Field-level restriction: shows the value only when the current role may see the field. */
export function Masked({ field, children }: { field: SensitiveField; children: ReactNode }) {
  const { sees } = useHrms();
  return sees(field) ? <>{children}</> : <span className="masked" title="Restricted for your role"><Lock size={13} />••••••</span>;
}

export function ReadOnlyNote({ module, action = 'edit' }: { module: ModuleKey; action?: Action }) {
  const { can, role } = useHrms();
  if (can(module, action)) return null;
  return <p className="note warn no-print" style={{ marginBottom: 14 }}><Lock size={16} />Your role ({role}) has view-only access here — actions are hidden.</p>;
}
