import 'server-only';
import { randomInt } from 'node:crypto';
import { requirePermission } from '../../auth/guard';
import type { AuthContext } from '../../auth/permissions';
import type { Action } from '../../../types/rbac';
import { HttpError } from '../../http';
import { db } from '../../db/client';

export type MeContext = AuthContext & { employee: NonNullable<AuthContext['employee']> };

/** Self-service caller: needs the ESS permission and a linked employee record (external auditors have none). */
export async function requireEmployee(action: Action = 'view'): Promise<MeContext> {
  const auth = await requirePermission('ess', action);
  if (!auth.employee) throw new HttpError(404, 'NO_EMPLOYEE_PROFILE', 'Your account isn’t linked to an employee profile.');
  return auth as MeContext;
}

/** Holidays that apply to an employee's location, as a set of "YYYY-MM-DD" (optional holidays aren't days off). */
export async function holidaySet(employeeId: string, from: string, to: string) {
  const emp = await db.employee.findUnique({ where: { id: employeeId }, select: { location: true } });
  const rows = await db.holiday.findMany({
    where: { date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) }, optional: false, OR: [{ location: null }, ...(emp?.location ? [{ location: emp.location }] : [])] },
    select: { date: true },
  });
  return new Set(rows.map(r => r.date.toISOString().slice(0, 10)));
}

/** Human-friendly unique reference such as CLM-2611-4821 (the unique index is the final guard). */
export function newReference(prefix: string) {
  const now = new Date();
  return `${prefix}-${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${randomInt(1000, 10000)}`;
}

/** Prisma Decimal / string / number → number for JSON responses. */
export const num = (value: { toString(): string } | number | null | undefined) => (value === null || value === undefined ? null : Number(value.toString()));
