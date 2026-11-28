import 'server-only';
import { db } from '../db/client';

export const employeeRepository = {
  /** What the approval engine needs to route a request: the manager and the department head. */
  async routingInfo(employeeId: string) {
    const emp = await db.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, managerId: true, department: { select: { headId: true, parent: { select: { headId: true } } } } },
    });
    if (!emp) return null;
    // Sub-departments usually have no head of their own; fall back to the parent department's head.
    return { id: emp.id, managerId: emp.managerId, departmentHeadId: emp.department.headId ?? emp.department.parent?.headId ?? null };
  },
  managerOf: async (employeeId: string) => (await db.employee.findUnique({ where: { id: employeeId }, select: { managerId: true } }))?.managerId ?? null,
  displayName: async (employeeId: string) => {
    const e = await db.employee.findUnique({ where: { id: employeeId }, select: { firstName: true, lastName: true } });
    return e ? `${e.firstName} ${e.lastName}` : 'Unknown';
  },
};
