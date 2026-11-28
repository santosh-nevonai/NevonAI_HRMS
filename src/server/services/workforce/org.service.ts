import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { maskFields } from '../../auth/permissions';
import { db } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { audit } from '../audit.service';
import { buildChain, parseLevels } from '../approval-chain';
import { notificationService } from '../notification.service';
import { assertEmployeeInScope, fullName, requireOrgWide, workforceScope } from './common';

const num = (v: { toString(): string } | null) => (v == null ? null : Number(v.toString()));

export type DepartmentInput = { code: string; name: string; parentId?: string | null; headId?: string | null; costCenter?: string | null; plannedHeadcount?: number | null };
export type DesignationInput = { title: string; departmentId: string; grade: string; payBandMin?: number | null; payBandMax?: number | null; eligibility?: string };

export const orgService = {
  /** Top-level departments with sub-departments, head and headcount (headcount counts everyone, not just the caller's scope). */
  async departments(includeInactive = false) {
    const rows = await db.department.findMany({
      where: includeInactive ? {} : { isActive: true }, orderBy: { name: 'asc' },
      include: { head: { select: { id: true, code: true, firstName: true, lastName: true } }, _count: { select: { employees: { where: { status: { not: 'EXITED' } } }, designations: { where: { isActive: true } } } } },
    });
    const present = (d: (typeof rows)[number]) => ({ id: d.id, code: d.code, name: d.name, costCenter: d.costCenter, plannedHeadcount: d.plannedHeadcount, isActive: d.isActive, parentId: d.parentId, head: d.head ? { id: d.head.id, code: d.head.code, name: fullName(d.head) } : null, directHeadcount: d._count.employees, designations: d._count.designations });
    return rows.filter(d => !d.parentId).map(d => {
      const subs = rows.filter(c => c.parentId === d.id).map(present);
      return { ...present(d), headcount: d._count.employees + subs.reduce((n, s) => n + s.directHeadcount, 0), subDepartments: subs };
    });
  },

  async saveDepartment(auth: AuthContext, id: string | null, input: DepartmentInput, request: Request) {
    requireOrgWide(auth);
    if (input.parentId) {
      const parent = await db.department.findUnique({ where: { id: input.parentId } });
      if (!parent || parent.parentId) throw unprocessable('A sub-department’s parent must be a top-level department.');
      if (id && input.parentId === id) throw unprocessable('A department can’t be its own parent.');
      if (id && await db.department.count({ where: { parentId: id } })) throw unprocessable('This department has sub-departments, so it must stay top-level.');
    }
    if (input.headId) {
      const head = await db.employee.findUnique({ where: { id: input.headId }, select: { status: true } });
      if (!head || head.status === 'EXITED') throw unprocessable('Choose a current employee as department head.');
    }
    if (!id && await db.department.findUnique({ where: { code: input.code } })) throw conflict(`Department code ${input.code} is already used.`);
    const data = { name: input.name.trim(), parentId: input.parentId ?? null, headId: input.headId ?? null, costCenter: input.costCenter ?? null, plannedHeadcount: input.plannedHeadcount ?? null };
    const saved = id
      ? await db.department.update({ where: { id }, data }).catch(() => { throw notFound('Department'); })
      : await db.department.create({ data: { ...data, code: input.code } });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'department', entityId: saved.code, detail: { name: saved.name } });
    return { id: saved.id };
  },

  /** Deactivates a department. Refused while people, sub-departments or designations still use it. */
  async deactivateDepartment(auth: AuthContext, id: string, request: Request) {
    requireOrgWide(auth);
    const d = await db.department.findUnique({ where: { id }, include: { _count: { select: { employees: { where: { status: { not: 'EXITED' } } }, children: { where: { isActive: true } }, designations: { where: { isActive: true } } } } } });
    if (!d) throw notFound('Department');
    const { employees, children, designations } = d._count;
    if (employees || children || designations) throw conflict(`Move ${[employees && `${employees} employee(s)`, children && `${children} sub-department(s)`, designations && `${designations} designation(s)`].filter(Boolean).join(', ')} first.`);
    await db.department.update({ where: { id }, data: { isActive: false } });
    await audit({ auth, request, action: 'DEACTIVATED', entity: 'department', entityId: d.code });
  },

  async designations(auth: AuthContext, departmentId?: string) {
    const rows = await db.designation.findMany({
      where: { isActive: true, ...(departmentId ? { departmentId } : {}) }, orderBy: [{ grade: 'desc' }, { title: 'asc' }],
      include: { department: { select: { id: true, name: true } }, _count: { select: { employees: { where: { status: { not: 'EXITED' } } } } } },
    });
    return rows.map(r => maskFields({ id: r.id, title: r.title, grade: r.grade, eligibility: r.eligibility, department: r.department, holders: r._count.employees, payBandMin: num(r.payBandMin), payBandMax: num(r.payBandMax) }, auth.fields));
  },

  async saveDesignation(auth: AuthContext, id: string | null, input: DesignationInput, request: Request) {
    requireOrgWide(auth);
    if ((input.payBandMin != null || input.payBandMax != null) && !auth.fields.salary) throw unprocessable('Your role can’t set pay bands.');
    if (input.payBandMin != null && input.payBandMax != null && input.payBandMin > input.payBandMax) throw unprocessable('The band minimum is above the maximum.');
    const dept = await db.department.findUnique({ where: { id: input.departmentId } });
    if (!dept?.isActive || dept.parentId) throw unprocessable('Designations belong to an active top-level department.');
    const clash = await db.designation.findFirst({ where: { departmentId: input.departmentId, title: input.title.trim(), NOT: id ? { id } : undefined } });
    if (clash) throw conflict('That department already has a designation with this title.');
    const data = { title: input.title.trim(), departmentId: input.departmentId, grade: input.grade.trim().toUpperCase(), eligibility: input.eligibility?.trim() ?? '', ...(auth.fields.salary ? { payBandMin: input.payBandMin ?? null, payBandMax: input.payBandMax ?? null } : {}) };
    const saved = id ? await db.designation.update({ where: { id }, data }).catch(() => { throw notFound('Designation'); }) : await db.designation.create({ data });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'designation', entityId: saved.id, detail: { title: saved.title, grade: saved.grade } });
    return { id: saved.id };
  },

  async deactivateDesignation(auth: AuthContext, id: string, request: Request) {
    requireOrgWide(auth);
    const d = await db.designation.findUnique({ where: { id }, include: { _count: { select: { employees: { where: { status: { not: 'EXITED' } } } } } } });
    if (!d) throw notFound('Designation');
    if (d._count.employees) throw conflict(`${d._count.employees} employee(s) still hold this designation.`);
    await db.designation.update({ where: { id }, data: { isActive: false } });
    await audit({ auth, request, action: 'DEACTIVATED', entity: 'designation', entityId: d.id, detail: { title: d.title } });
  },

  /** Reporting tree within the caller's scope (flat; clients build the hierarchy from managerId). */
  async tree(auth: AuthContext) {
    const rows = await db.employee.findMany({
      where: await workforceScope(auth, { status: { not: 'EXITED' } }), orderBy: { code: 'asc' },
      select: { id: true, code: true, firstName: true, lastName: true, managerId: true, status: true, designation: { select: { title: true } }, department: { select: { name: true, parent: { select: { name: true } } } } },
    });
    return rows.map(r => ({ id: r.id, code: r.code, name: fullName(r), managerId: r.managerId, status: r.status, designation: r.designation.title, department: r.department.parent?.name ?? r.department.name, subDepartment: r.department.parent ? r.department.name : null }));
  },

  /** Company → department → sub-department → designation → employees, within scope. */
  async structure(auth: AuthContext) {
    const [departments, people] = await Promise.all([
      orgService.departments(),
      db.employee.findMany({ where: await workforceScope(auth, { status: { not: 'EXITED' } }), select: { id: true, code: true, firstName: true, lastName: true, departmentId: true, designation: { select: { title: true, grade: true } } }, orderBy: { code: 'asc' } }),
    ]);
    const postsOf = (departmentId: string) => {
      const here = people.filter(p => p.departmentId === departmentId);
      const titles = [...new Set(here.map(p => p.designation.title))];
      return titles.map(title => ({ title, grade: here.find(p => p.designation.title === title)!.designation.grade, employees: here.filter(p => p.designation.title === title).map(p => ({ id: p.id, code: p.code, name: fullName(p) })) }));
    };
    return {
      company: 'NevonAI', employees: people.length,
      departments: departments.map(d => ({ id: d.id, code: d.code, name: d.name, head: d.head, posts: postsOf(d.id), subDepartments: d.subDepartments.map(s => ({ id: s.id, code: s.code, name: s.name, posts: postsOf(s.id) })) }))
        .filter(d => d.posts.length || d.subDepartments.some(s => s.posts.length)),
    };
  },

  async headcount(auth: AuthContext) {
    const [departments, scoped] = await Promise.all([
      orgService.departments(),
      db.employee.findMany({ where: await workforceScope(auth, { status: { not: 'EXITED' } }), select: { departmentId: true, department: { select: { parentId: true } }, designationId: true, status: true } }),
    ]);
    return departments.map(d => {
      const mine = scoped.filter(e => e.departmentId === d.id || e.department.parentId === d.id);
      return { id: d.id, name: d.name, plannedHeadcount: d.plannedHeadcount, headcount: mine.length, posts: new Set(mine.map(e => e.designationId)).size, onProbation: mine.filter(e => e.status === 'PROBATION').length, onNotice: mine.filter(e => e.status === 'NOTICE_PERIOD').length };
    }).filter(d => d.headcount > 0);
  },

  /**
   * Moves an employee to a new reporting manager. Refuses cycles; steps of the employee's pending
   * approvals that were waiting on the old manager move to the new one.
   */
  async reassignManager(auth: AuthContext, employeeId: string, managerId: string, request: Request) {
    await assertEmployeeInScope(auth, employeeId);
    if (employeeId === managerId) throw unprocessable('Someone can’t report to themselves.');
    const [employee, manager] = await Promise.all([
      db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, code: true, firstName: true, lastName: true, managerId: true } }),
      db.employee.findUnique({ where: { id: managerId }, select: { id: true, firstName: true, lastName: true, status: true, managerId: true } }),
    ]);
    if (!manager || manager.status === 'EXITED') throw unprocessable('Choose a current employee as the new manager.');
    if (employee.managerId === managerId) throw unprocessable(`${fullName(employee)} already reports to ${fullName(manager)}.`);
    // Walk up from the new manager: if we meet the employee, the move would create a loop.
    let cursor: string | null = manager.managerId;
    for (let hops = 0; cursor && hops < 100; hops++) {
      if (cursor === employeeId) throw unprocessable(`${fullName(manager)} reports up to ${fullName(employee)}, so this would create a loop.`);
      cursor = (await db.employee.findUnique({ where: { id: cursor }, select: { managerId: true } }))?.managerId ?? null;
    }
    const oldManagerId = employee.managerId;
    const rerouted = await db.$transaction(async tx => {
      await tx.employee.update({ where: { id: employeeId }, data: { managerId } });
      if (!oldManagerId) return 0;
      const { count } = await tx.approvalStep.updateMany({
        where: { approverEmployeeId: oldManagerId, status: { in: ['PENDING', 'WAITING'] }, request: { status: 'PENDING', requesterEmployeeId: employeeId } },
        data: { approverEmployeeId: managerId },
      });
      return count;
    });
    await notificationService.toEmployee(managerId, { kind: 'org.reassigned', title: `${fullName(employee)} now reports to you${rerouted ? ` (${rerouted} pending request${rerouted === 1 ? '' : 's'} moved to you)` : ''}`, link: rerouted ? '/approvals' : '/org-tree' });
    await audit({ auth, request, action: 'REASSIGNED', entity: 'employee', entityId: employee.code, detail: { fromManager: oldManagerId, toManager: managerId, reroutedApprovalSteps: rerouted } });
    return { employeeId, managerId, reroutedApprovalSteps: rerouted };
  },

  /** The approval chains a request from this employee would follow today. */
  async routingPreview(auth: AuthContext, employeeId: string) {
    await assertEmployeeInScope(auth, employeeId);
    const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, managerId: true, department: { select: { headId: true, parent: { select: { headId: true } } } } } });
    const requester = { id: emp.id, managerId: emp.managerId, departmentHeadId: emp.department.headId ?? emp.department.parent?.headId ?? null };
    const workflows = await db.approvalWorkflow.findMany({ where: { key: { in: ['leave', 'regularization', 'expense', 'overtime'] } } });
    const scenarios = [
      { key: 'leave', label: 'Leave (1–3 days)', context: { days: 1 } }, { key: 'leave', label: 'Leave (4+ days)', context: { days: 5 } },
      { key: 'regularization', label: 'Attendance regularization', context: {} }, { key: 'overtime', label: 'Overtime', context: {} },
      { key: 'expense', label: 'Expense claim over ₹10,000', context: { amount: 15000 } },
    ];
    const plans = scenarios.map(s => { const w = workflows.find(x => x.key === s.key)!; return { ...s, slaHours: w.slaHours, steps: buildChain(parseLevels(w.levels), requester, s.context) }; });
    const ids = [...new Set(plans.flatMap(p => p.steps.map(s => s.approverEmployeeId)).filter((x): x is string => Boolean(x)))];
    const names = new Map((await db.employee.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } })).map(e => [e.id, fullName(e)]));
    const roles = new Map((await db.role.findMany({ select: { key: true, name: true } })).map(r => [r.key, r.name]));
    return plans.map(p => ({ scenario: p.label, slaHours: p.slaHours, steps: p.steps.map(s => ({ label: s.label, approver: s.approverEmployeeId ? names.get(s.approverEmployeeId) ?? null : `Any ${roles.get(s.approverRoleKey!) ?? s.approverRoleKey}` })) }));
  },
};
