/* Pure permission logic (no I/O) so it can be unit-tested and shared by every route. */
import type { Action, ModuleKey, Scope, SensitiveField } from '../../types/rbac';

export type Grants = Partial<Record<ModuleKey, { actions: Action[]; scope: Scope }>>;
export type FieldVisibility = Record<SensitiveField, boolean>;

export type AuthContext = {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  role: { key: string; name: string };
  employee: { id: string; code: string; departmentId: string; managerId: string | null } | null;
  permissions: Grants;
  fields: FieldVisibility;
};

export function can(auth: Pick<AuthContext, 'permissions'>, module: ModuleKey, action: Action) {
  return Boolean(auth.permissions[module]?.actions.includes(action));
}

export function scopeOf(auth: Pick<AuthContext, 'permissions'>, module: ModuleKey): Scope | null {
  return auth.permissions[module]?.scope ?? null;
}

/** Which columns each sensitive-field group covers. */
export const FIELD_COLUMNS: Record<SensitiveField, string[]> = {
  salary: ['annualCtc', 'payBandMin', 'payBandMax'],
  bank: ['bankAccount', 'bankIfsc'],
  statutory: ['pan', 'uan', 'esiNumber'],
};

/**
 * Nulls out restricted values and lists what was hidden, so the UI can show a lock instead of a blank.
 * People always see their own record in full.
 */
export function maskFields<T extends Record<string, unknown>>(record: T, fields: FieldVisibility, isSelf = false) {
  const restricted: SensitiveField[] = [];
  const out: Record<string, unknown> = { ...record };
  if (!isSelf) {
    for (const field of Object.keys(FIELD_COLUMNS) as SensitiveField[]) {
      if (fields[field]) continue;
      const present = FIELD_COLUMNS[field].filter(column => column in out);
      if (!present.length) continue;
      restricted.push(field);
      for (const column of present) out[column] = null;
    }
  }
  return { ...out, restrictedFields: restricted } as T & { restrictedFields: SensitiveField[] };
}
