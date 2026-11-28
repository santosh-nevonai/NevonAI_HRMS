import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { scopeOf } from '../../auth/permissions';
import { employeeScopeWhere } from '../../auth/scope';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { notFound } from '../../http';

/** Employees the caller may see in the Time & leave module (Team / Department / Organization). */
export async function timeScope(auth: AuthContext, extra: Prisma.EmployeeWhereInput = {}): Promise<Prisma.EmployeeWhereInput> {
  return { AND: [await employeeScopeWhere(auth, scopeOf(auth, 'time')), { status: { not: 'EXITED' } }, extra] };
}

/** Throws 404 unless the employee is inside the caller's Time & leave scope. */
export async function assertInScope(auth: AuthContext, employeeId: string) {
  const found = await db.employee.findFirst({ where: { AND: [await timeScope(auth), { id: employeeId }] }, select: { id: true } });
  if (!found) throw notFound('Employee');
}

export const fullName = (e: { firstName: string; lastName: string }) => `${e.firstName} ${e.lastName}`;
