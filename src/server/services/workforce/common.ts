import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { maskFields, scopeOf } from '../../auth/permissions';
import { employeeScopeWhere } from '../../auth/scope';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { forbidden, notFound } from '../../http';
import { isoDay } from '../../lib/dates';

/** Employees visible in the Workforce module for this caller (Team / Department / Organization). */
export async function workforceScope(auth: AuthContext, extra: Prisma.EmployeeWhereInput = {}): Promise<Prisma.EmployeeWhereInput> {
  return { AND: [await employeeScopeWhere(auth, scopeOf(auth, 'employees')), extra] };
}

export async function assertEmployeeInScope(auth: AuthContext, employeeId: string) {
  const found = await db.employee.findFirst({ where: { AND: [await workforceScope(auth), { id: employeeId }] }, select: { id: true } });
  if (!found) throw notFound('Employee');
}

/** Org-structure changes (departments, designations) need org-wide scope, not just the action. */
export function requireOrgWide(auth: AuthContext) {
  if (scopeOf(auth, 'employees') !== 'Organization') throw forbidden('Only roles with organization-wide access can change the org structure.');
}

export const employeeInclude = {
  department: { select: { id: true, name: true, parent: { select: { id: true, name: true } } } },
  designation: { select: { id: true, title: true, grade: true } },
  manager: { select: { id: true, code: true, firstName: true, lastName: true } },
  user: { select: { id: true, email: true, status: true, role: { select: { name: true } } } },
  _count: { select: { reports: true } },
} satisfies Prisma.EmployeeInclude;

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;
const num = (v: { toString(): string } | null) => (v == null ? null : Number(v.toString()));
const day = (d: Date | null) => (d ? isoDay(d) : null);

/** API shape of an employee, with salary/bank/statutory masked unless the caller may see them (or it's their own record). */
export function presentEmployee(e: EmployeeRow, auth: AuthContext) {
  return maskFields({
    id: e.id, code: e.code, firstName: e.firstName, lastName: e.lastName, name: `${e.firstName} ${e.lastName}`,
    workEmail: e.workEmail, phone: e.phone, location: e.location, status: e.status,
    dateOfJoining: day(e.dateOfJoining), dateOfBirth: day(e.dateOfBirth), probationEndsOn: day(e.probationEndsOn), exitDate: day(e.exitDate), exitReason: e.exitReason,
    department: { id: e.department.id, name: e.department.name, parent: e.department.parent?.name ?? null, rootId: e.department.parent?.id ?? e.department.id },
    designation: e.designation, manager: e.manager ? { id: e.manager.id, code: e.manager.code, name: `${e.manager.firstName} ${e.manager.lastName}` } : null,
    directReports: e._count.reports,
    login: e.user ? { email: e.user.email, status: e.user.status, role: e.user.role.name } : null,
    annualCtc: num(e.annualCtc), bankAccount: e.bankAccount, bankIfsc: e.bankIfsc, pan: e.pan, uan: e.uan, esiNumber: e.esiNumber,
  }, auth.fields, e.id === auth.employee?.id);
}

export const fullName = (e: { firstName: string; lastName: string }) => `${e.firstName} ${e.lastName}`;
