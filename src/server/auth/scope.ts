import 'server-only';
import type { Scope } from '../../types/rbac';
import { db } from '../db/client';
import type { Prisma } from '../db/generated/client';
import type { AuthContext } from './permissions';

const NONE: Prisma.EmployeeWhereInput = { id: { in: [] } };

/** The actor's top-level department plus its sub-departments. */
export async function departmentFamily(departmentId: string) {
  const dept = await db.department.findUnique({ where: { id: departmentId }, select: { id: true, parentId: true } });
  if (!dept) return [];
  const rootId = dept.parentId ?? dept.id;
  const children = await db.department.findMany({ where: { parentId: rootId }, select: { id: true } });
  return [rootId, ...children.map(c => c.id)];
}

/**
 * Prisma filter that limits employee records to a data scope:
 * Self = own record · Team = self + direct reports · Department = own department tree · Organization = everyone.
 */
export async function employeeScopeWhere(auth: AuthContext, scope: Scope | null): Promise<Prisma.EmployeeWhereInput> {
  if (scope === 'Organization') return {};
  if (!scope || !auth.employee) return NONE;
  if (scope === 'Self') return { id: auth.employee.id };
  if (scope === 'Team') return { OR: [{ id: auth.employee.id }, { managerId: auth.employee.id }] };
  return { departmentId: { in: await departmentFamily(auth.employee.departmentId) } };
}
