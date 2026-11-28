import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { scopeOf } from '../../auth/permissions';
import { employeeScopeWhere } from '../../auth/scope';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, notFound, unprocessable } from '../../http';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { fullName } from './common';

export type Kind = 'ONBOARDING' | 'OFFBOARDING';
type TemplateTask = { label: string; owner: string };
const DEFAULT_TEMPLATE: Record<Kind, string> = { ONBOARDING: 'Standard onboarding', OFFBOARDING: 'Standard offboarding' };

function parseTasks(value: unknown): TemplateTask[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is TemplateTask => typeof t?.label === 'string' && typeof t?.owner === 'string');
}

/** Checklists the caller may see: those for employees in scope, plus joiners without a record yet (org/department-wide HR only). */
async function checklistScope(auth: AuthContext): Promise<Prisma.LifecycleChecklistWhereInput> {
  const scope = scopeOf(auth, 'employees');
  if (scope === 'Organization') return {};
  // Use an explicit `is`: on an optional relation, an empty shorthand filter (`employee: {}`) doesn't mean "any employee".
  const inScope: Prisma.LifecycleChecklistWhereInput = { employee: { is: await employeeScopeWhere(auth, scope) } };
  return scope === 'Department' ? { OR: [inScope, { employeeId: null }] } : inScope;
}

function present(c: Prisma.LifecycleChecklistGetPayload<{ include: { tasks: { include: { doneBy: { select: { email: true } } } }; employee: { select: { id: true; code: true; firstName: true; lastName: true } } } }>) {
  const tasks = [...c.tasks].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    id: c.id, kind: c.kind, status: c.status, personName: c.personName, title: c.title, keyDate: isoDay(c.keyDate),
    employee: c.employee ? { id: c.employee.id, code: c.employee.code, name: fullName(c.employee) } : null,
    progress: { done: tasks.filter(t => t.done).length, total: tasks.length },
    tasks: tasks.map(t => ({ id: t.id, label: t.label, owner: t.owner, done: t.done, doneBy: t.doneBy?.email ?? null, doneAt: t.doneAt?.toISOString() ?? null })),
  };
}
const include = { tasks: { include: { doneBy: { select: { email: true } } } }, employee: { select: { id: true, code: true, firstName: true, lastName: true } } } as const;

export const lifecycleService = {
  async templates(kind?: Kind) {
    const rows = await db.lifecycleTemplate.findMany({ where: { isActive: true, ...(kind ? { kind } : {}) }, orderBy: { name: 'asc' } });
    return rows.map(t => ({ id: t.id, kind: t.kind, name: t.name, tasks: parseTasks(t.tasks) }));
  },

  async saveTemplate(auth: AuthContext, id: string | null, input: { kind: Kind; name: string; tasks: TemplateTask[]; isActive?: boolean }, request: Request) {
    if (!input.tasks.length) throw unprocessable('Add at least one task.');
    const clash = await db.lifecycleTemplate.findFirst({ where: { kind: input.kind, name: input.name.trim(), NOT: id ? { id } : undefined } });
    if (clash) throw conflict('A template with that name already exists.');
    const data = { kind: input.kind, name: input.name.trim(), tasks: input.tasks as unknown as Prisma.InputJsonValue, isActive: input.isActive ?? true };
    const t = id ? await db.lifecycleTemplate.update({ where: { id }, data }).catch(() => { throw notFound('Template'); }) : await db.lifecycleTemplate.create({ data });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'lifecycle_template', entityId: t.id, detail: { name: t.name, tasks: input.tasks.length } });
    return { id: t.id };
  },

  async list(auth: AuthContext, kind?: Kind, status: 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'ALL' = 'OPEN') {
    const rows = await db.lifecycleChecklist.findMany({
      where: { AND: [await checklistScope(auth), kind ? { kind } : {}, status === 'ALL' ? {} : { status }] },
      orderBy: { keyDate: 'asc' }, include,
    });
    return rows.map(present);
  },

  /** Starts a checklist from a template, for an existing employee or a named joiner. */
  async start(auth: AuthContext, input: { kind: Kind; templateId: string; employeeId?: string; personName?: string; title?: string; keyDate: string }, request: Request) {
    const template = await db.lifecycleTemplate.findUnique({ where: { id: input.templateId } });
    if (!template?.isActive || template.kind !== input.kind) throw unprocessable('Choose an active template of the same kind.');
    let personName = input.personName?.trim() ?? '';
    let title = input.title?.trim() ?? '';
    if (input.employeeId) {
      const emp = await db.employee.findFirst({ where: { AND: [await employeeScopeWhere(auth, scopeOf(auth, 'employees')), { id: input.employeeId }] }, select: { firstName: true, lastName: true, designation: { select: { title: true } }, department: { select: { name: true } } } });
      if (!emp) throw notFound('Employee');
      if (await db.lifecycleChecklist.findFirst({ where: { employeeId: input.employeeId, kind: input.kind, status: 'OPEN' } })) throw conflict(`There’s already an open ${input.kind.toLowerCase()} checklist for this employee.`);
      personName = fullName(emp);
      title ||= `${emp.designation.title} · ${emp.department.name}`;
    }
    if (!personName) throw unprocessable('Choose an employee or enter the joiner’s name.');
    const tasks = parseTasks(template.tasks);
    const created = await db.lifecycleChecklist.create({
      data: { kind: input.kind, employeeId: input.employeeId ?? null, personName, title: title || template.name, keyDate: dateOnly(input.keyDate), templateId: template.id, tasks: { create: tasks.map((t, i) => ({ sortOrder: i, label: t.label, owner: t.owner })) } },
      include,
    });
    await audit({ auth, request, action: 'STARTED', entity: 'lifecycle', entityId: created.id, detail: { kind: input.kind, person: personName } });
    return present(created);
  },

  /** Used by employee create / notice: starts the default template if one exists and nothing is open. */
  async startFromDefault(auth: AuthContext, kind: Kind, employeeId: string, request: Request) {
    const template = await db.lifecycleTemplate.findFirst({ where: { kind, name: DEFAULT_TEMPLATE[kind], isActive: true } });
    if (!template) return null;
    if (await db.lifecycleChecklist.findFirst({ where: { employeeId, kind, status: 'OPEN' } })) return null;
    const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { dateOfJoining: true, exitDate: true } });
    const keyDate = kind === 'ONBOARDING' ? isoDay(emp.dateOfJoining) : emp.exitDate ? isoDay(emp.exitDate) : istDate();
    return lifecycleService.start(auth, { kind, templateId: template.id, employeeId, keyDate }, request);
  },

  async setTask(auth: AuthContext, checklistId: string, taskId: string, done: boolean, request: Request) {
    const checklist = await db.lifecycleChecklist.findFirst({ where: { AND: [await checklistScope(auth), { id: checklistId }] }, include: { tasks: true } });
    if (!checklist) throw notFound('Checklist');
    if (checklist.status === 'CANCELLED') throw conflict('This checklist was cancelled.');
    const task = checklist.tasks.find(t => t.id === taskId);
    if (!task) throw notFound('Task');
    await db.lifecycleTask.update({ where: { id: taskId }, data: { done, doneById: done ? auth.userId : null, doneAt: done ? new Date() : null } });
    const allDone = checklist.tasks.every(t => (t.id === taskId ? done : t.done));
    await db.lifecycleChecklist.update({ where: { id: checklistId }, data: { status: allDone ? 'COMPLETED' : 'OPEN' } });
    await audit({ auth, request, action: done ? 'TASK_DONE' : 'TASK_REOPENED', entity: 'lifecycle', entityId: checklistId, detail: { task: task.label } });
    return present(await db.lifecycleChecklist.findUniqueOrThrow({ where: { id: checklistId }, include }));
  },

  async cancel(auth: AuthContext, checklistId: string, request: Request) {
    const checklist = await db.lifecycleChecklist.findFirst({ where: { AND: [await checklistScope(auth), { id: checklistId }] } });
    if (!checklist) throw notFound('Checklist');
    if (checklist.status !== 'OPEN') throw conflict('Only open checklists can be cancelled.');
    await db.lifecycleChecklist.update({ where: { id: checklistId }, data: { status: 'CANCELLED' } });
    await audit({ auth, request, action: 'CANCELLED', entity: 'lifecycle', entityId: checklistId });
  },
};
