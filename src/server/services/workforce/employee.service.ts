import 'server-only';
import { defaultStructureFor } from '../../payroll/defaults';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { addDays, dateOnly, istDate, isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { hashPassword, passwordProblems } from '../../auth/password';
import { notificationService } from '../notification.service';
import { employeeInclude, fullName, presentEmployee, workforceScope } from './common';
import { lifecycleService } from './lifecycle.service';

export type ListQuery = { search?: string; departmentId?: string; status?: 'ACTIVE' | 'PROBATION' | 'NOTICE_PERIOD' | 'EXITED'; page: number; pageSize: number };
export type EmployeeInput = {
  firstName: string; lastName: string; workEmail: string; phone?: string; location?: string; dateOfJoining: string; dateOfBirth?: string;
  departmentId: string; designationId: string; managerId: string;
  annualCtc?: number; bankAccount?: string; bankIfsc?: string; pan?: string; uan?: string;
  createLogin?: boolean; roleKey?: string; password?: string; startOnboarding?: boolean;
};
export type EmployeePatch = Partial<Omit<EmployeeInput, 'managerId' | 'createLogin' | 'roleKey' | 'password' | 'startOnboarding'>> & { probationEndsOn?: string; esiNumber?: string };

const SENSITIVE: Record<string, 'salary' | 'bank' | 'statutory'> = { annualCtc: 'salary', bankAccount: 'bank', bankIfsc: 'bank', pan: 'statutory', uan: 'statutory', esiNumber: 'statutory' };
const PROBATION_MONTHS = 6;
/** Roles an HR user may give a new login without being an admin themselves. */
const BASIC_ROLES = new Set(['EMPLOYEE', 'REPORTING_MANAGER', 'DEPARTMENT_HEAD', 'RECRUITER']);

function assertCanWriteSensitive(auth: AuthContext, input: Record<string, unknown>) {
  for (const [field, group] of Object.entries(SENSITIVE)) {
    if (input[field] !== undefined && !auth.fields[group]) throw forbidden(`Your role can’t set ${group} details.`);
  }
}

/** The designation must belong to the employee's department (or its parent department). */
async function assertPlacement(departmentId: string, designationId: string) {
  const dept = await db.department.findUnique({ where: { id: departmentId }, select: { isActive: true, parentId: true } });
  if (!dept?.isActive) throw unprocessable('Choose an active department.');
  const designation = await db.designation.findUnique({ where: { id: designationId }, select: { isActive: true, departmentId: true } });
  if (!designation?.isActive) throw unprocessable('Choose an active designation.');
  if (designation.departmentId !== (dept.parentId ?? departmentId)) throw unprocessable('That designation belongs to a different department.');
}

async function nextCode() {
  const codes = await db.employee.findMany({ select: { code: true } });
  const max = codes.reduce((n, c) => Math.max(n, Number(c.code.replace(/\D/g, '')) || 0), 0);
  return `NV-${String(max + 1).padStart(3, '0')}`;
}

async function load(auth: AuthContext, id: string) {
  // Look up by UUID or by employee code (NV-014). Never build `{ id: undefined }`: Prisma treats it as "no condition".
  const key: Prisma.EmployeeWhereInput = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? { id } : { code: id.toUpperCase() };
  const e = await db.employee.findFirst({ where: { AND: [await workforceScope(auth), key] }, include: employeeInclude });
  if (!e) throw notFound('Employee');
  return e;
}

/** First compensation record for a new joiner, on the default structure for their grade and department. */
async function openingCompensation(auth: AuthContext, employeeId: string, annualCtc: number, dateOfJoining: string) {
  const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { designation: { select: { grade: true } }, department: { select: { name: true, parent: { select: { name: true } } } } } });
  const structure = await db.salaryStructure.findFirst({ where: { name: defaultStructureFor(emp.designation.grade, emp.department.parent?.name ?? emp.department.name), isActive: true } })
    ?? await db.salaryStructure.findFirst({ where: { isActive: true, grades: { has: emp.designation.grade } } });
  if (!structure) return; // Payroll will ask for compensation before locking the run.
  await db.employeeCompensation.create({ data: { employeeId, structureId: structure.id, annualCtc, effectiveFrom: dateOnly(dateOfJoining), reason: 'Opening compensation (new joiner)', createdBy: auth.name } });
}

export const employeeService = {
  async list(auth: AuthContext, q: ListQuery) {
    const filters: Prisma.EmployeeWhereInput[] = [];
    if (q.departmentId) filters.push({ OR: [{ departmentId: q.departmentId }, { department: { parentId: q.departmentId } }] });
    if (q.status) filters.push({ status: q.status }); else filters.push({ status: { not: 'EXITED' } });
    if (q.search) filters.push({ OR: (['firstName', 'lastName', 'code', 'workEmail'] as const).map(f => ({ [f]: { contains: q.search, mode: 'insensitive' as const } })) });
    const where = await workforceScope(auth, { AND: filters });
    const [total, rows, byStatus] = await Promise.all([
      db.employee.count({ where }),
      db.employee.findMany({ where, include: employeeInclude, orderBy: { code: 'asc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      db.employee.groupBy({ by: ['status'], where: await workforceScope(auth), _count: { _all: true } }),
    ]);
    return { data: rows.map(e => presentEmployee(e, auth)), total, page: q.page, pageSize: q.pageSize, counts: Object.fromEntries(byStatus.map(s => [s.status, s._count._all])) };
  },

  async get(auth: AuthContext, id: string, request: Request) {
    const e = await load(auth, id);
    const shown = presentEmployee(e, auth);
    if (shown.restrictedFields.length < 3 && e.id !== auth.employee?.id) await audit({ auth, request, action: 'VIEWED_SENSITIVE', entity: 'employee', entityId: e.code });
    return shown;
  },

  async create(auth: AuthContext, input: EmployeeInput, request: Request) {
    assertCanWriteSensitive(auth, input as unknown as Record<string, unknown>);
    await assertPlacement(input.departmentId, input.designationId);
    const manager = await db.employee.findUnique({ where: { id: input.managerId }, select: { status: true } });
    if (!manager || manager.status === 'EXITED') throw unprocessable('Choose a current employee as reporting manager.');
    const email = input.workEmail.trim().toLowerCase();
    if (await db.employee.findUnique({ where: { workEmail: email } })) throw conflict('An employee with that work email already exists.');
    if (input.createLogin) {
      const roleKey = input.roleKey ?? 'EMPLOYEE';
      if (!BASIC_ROLES.has(roleKey) && auth.role.key !== 'SUPER_ADMIN' && auth.role.key !== 'HR_ADMIN') throw forbidden('Only HR Admin or Super Admin can grant that role.');
      if (roleKey === 'SUPER_ADMIN' && auth.role.key !== 'SUPER_ADMIN') throw forbidden('Only a Super Admin can grant Super Admin.');
      if (await db.user.findUnique({ where: { email } })) throw conflict('A login with that email already exists.');
      const problems = passwordProblems(input.password ?? '');
      if (problems.length) throw unprocessable(`The password needs ${problems.join(' and ')}.`);
    }
    const code = await nextCode();
    const created = await db.employee.create({
      data: {
        code, firstName: input.firstName.trim(), lastName: input.lastName.trim(), workEmail: email, phone: input.phone ?? null, location: input.location ?? null,
        dateOfJoining: dateOnly(input.dateOfJoining), dateOfBirth: input.dateOfBirth ? dateOnly(input.dateOfBirth) : null,
        probationEndsOn: dateOnly(addDays(input.dateOfJoining, PROBATION_MONTHS * 30)), status: 'PROBATION',
        departmentId: input.departmentId, designationId: input.designationId, managerId: input.managerId,
        annualCtc: input.annualCtc ?? null, bankAccount: input.bankAccount ?? null, bankIfsc: input.bankIfsc ?? null, pan: input.pan ?? null, uan: input.uan ?? null,
      },
      include: employeeInclude,
    });
    if (input.createLogin) {
      // The admin sets the first password here (no email invite until email delivery exists). The employee can change it in My profile.
      const role = await db.role.findUniqueOrThrow({ where: { key: input.roleKey ?? 'EMPLOYEE' } });
      await db.user.create({ data: { email, roleId: role.id, employeeId: created.id, passwordHash: await hashPassword(input.password!), passwordChangedAt: new Date() } });
    }
    if (input.annualCtc) await openingCompensation(auth, created.id, input.annualCtc, input.dateOfJoining);
    if (input.startOnboarding) await lifecycleService.startFromDefault(auth, 'ONBOARDING', created.id, request);
    await notificationService.toEmployee(input.managerId, { kind: 'employee.joined', title: `${fullName(created)} will join your team on ${input.dateOfJoining}`, link: '/employees' });
    await audit({ auth, request, action: 'CREATED', entity: 'employee', entityId: code, detail: { department: created.department.name, designation: created.designation.title, login: Boolean(input.createLogin) } });
    return presentEmployee(created, auth);
  },

  async update(auth: AuthContext, id: string, patch: EmployeePatch, request: Request) {
    const e = await load(auth, id);
    assertCanWriteSensitive(auth, patch as Record<string, unknown>);
    if (patch.departmentId || patch.designationId) await assertPlacement(patch.departmentId ?? e.departmentId, patch.designationId ?? e.designation.id);
    if (patch.workEmail && patch.workEmail.toLowerCase() !== e.workEmail && await db.employee.findUnique({ where: { workEmail: patch.workEmail.toLowerCase() } })) throw conflict('Another employee already uses that work email.');
    const data: Prisma.EmployeeUncheckedUpdateInput = {};
    const set = <K extends keyof EmployeePatch>(k: K, v: unknown) => { if (patch[k] !== undefined) (data as Record<string, unknown>)[k] = v; };
    set('firstName', patch.firstName?.trim()); set('lastName', patch.lastName?.trim()); set('workEmail', patch.workEmail?.toLowerCase());
    set('phone', patch.phone); set('location', patch.location); set('departmentId', patch.departmentId); set('designationId', patch.designationId);
    set('dateOfJoining', patch.dateOfJoining && dateOnly(patch.dateOfJoining)); set('dateOfBirth', patch.dateOfBirth && dateOnly(patch.dateOfBirth));
    set('probationEndsOn', patch.probationEndsOn && dateOnly(patch.probationEndsOn));
    // CTC changes go through Payroll (effective date, structure, history); re-sending the same value is fine.
    if (patch.annualCtc !== undefined) {
      if (Number(patch.annualCtc) !== Number(e.annualCtc ?? NaN)) throw unprocessable('Change the CTC from Payroll → Salary structures → Employee compensation, so it has an effective date and history.');
      delete patch.annualCtc;
    }
    for (const f of Object.keys(SENSITIVE)) set(f as keyof EmployeePatch, (patch as Record<string, unknown>)[f]);
    if (!Object.keys(data).length) throw unprocessable('Nothing to update.');
    const updated = await db.employee.update({ where: { id: e.id }, data, include: employeeInclude });
    // Record which fields changed; sensitive values themselves never go into the audit log.
    await audit({ auth, request, action: 'UPDATED', entity: 'employee', entityId: e.code, detail: { fields: Object.keys(data) } });
    return presentEmployee(updated, auth);
  },

  /** Confirm probation, serve notice (starts offboarding), withdraw notice, or exit (disables the login). */
  async changeStatus(auth: AuthContext, id: string, input: { status: 'ACTIVE' | 'NOTICE_PERIOD' | 'EXITED'; effectiveDate?: string; lastWorkingDay?: string; reason: string }, request: Request) {
    const e = await load(auth, id);
    const from = e.status;
    const effective = input.effectiveDate ?? istDate();
    const allowed: Record<string, string[]> = { PROBATION: ['ACTIVE', 'NOTICE_PERIOD', 'EXITED'], ACTIVE: ['NOTICE_PERIOD', 'EXITED'], NOTICE_PERIOD: ['ACTIVE', 'EXITED'], EXITED: [] };
    if (!allowed[from].includes(input.status)) throw unprocessable(`Can’t change status from ${from.toLowerCase().replace('_', ' ')} to ${input.status.toLowerCase().replace('_', ' ')}.`);
    if (input.status === 'NOTICE_PERIOD' && (!input.lastWorkingDay || input.lastWorkingDay < effective)) throw unprocessable('Give a last working day on or after the notice date.');
    if (input.status === 'EXITED') {
      if (e._count.reports > 0) throw conflict(`Reassign ${e._count.reports} direct report${e._count.reports === 1 ? '' : 's'} before this employee exits.`);
      if (await db.department.count({ where: { headId: e.id, isActive: true } })) throw conflict('Appoint a new department head before this employee exits.');
    }
    await db.$transaction(async tx => {
      await tx.employeeStatusChange.create({ data: { employeeId: e.id, fromStatus: from, toStatus: input.status, effectiveDate: dateOnly(effective), reason: input.reason.trim(), changedById: auth.userId } });
      const data: Prisma.EmployeeUncheckedUpdateInput = { status: input.status };
      if (input.status === 'NOTICE_PERIOD') { data.exitDate = dateOnly(input.lastWorkingDay!); data.exitReason = input.reason.trim(); }
      if (input.status === 'ACTIVE' && from === 'NOTICE_PERIOD') { data.exitDate = null; data.exitReason = null; }
      if (input.status === 'EXITED') { data.exitDate = e.exitDate ?? dateOnly(effective); data.exitReason = e.exitReason ?? input.reason.trim(); }
      await tx.employee.update({ where: { id: e.id }, data });
      if (input.status === 'NOTICE_PERIOD') {
        // Everything the leaver holds becomes due for return.
        await tx.asset.updateMany({ where: { status: 'ALLOCATED', assignments: { some: { employeeId: e.id, returnedOn: null } } }, data: { status: 'RETURN_DUE' } });
      }
      if (input.status === 'ACTIVE' && from === 'NOTICE_PERIOD') {
        await tx.asset.updateMany({ where: { status: 'RETURN_DUE', assignments: { some: { employeeId: e.id, returnedOn: null } } }, data: { status: 'ALLOCATED' } });
      }
      if (input.status === 'EXITED' && e.user) {
        await tx.user.update({ where: { id: e.user.id }, data: { status: 'DISABLED' } });
        await tx.session.deleteMany({ where: { userId: e.user.id } });
      }
    });
    if (input.status === 'NOTICE_PERIOD') await lifecycleService.startFromDefault(auth, 'OFFBOARDING', e.id, request);
    if (input.status === 'ACTIVE' && from === 'NOTICE_PERIOD') await db.lifecycleChecklist.updateMany({ where: { employeeId: e.id, kind: 'OFFBOARDING', status: 'OPEN' }, data: { status: 'CANCELLED' } });
    await notificationService.toEmployee(e.managerId, { kind: 'employee.status', title: `${fullName(e)}: ${input.status === 'ACTIVE' ? (from === 'PROBATION' ? 'probation confirmed' : 'notice withdrawn') : input.status === 'NOTICE_PERIOD' ? `notice served, last day ${input.lastWorkingDay}` : 'has exited'}`, link: '/employees' });
    await audit({ auth, request, action: 'STATUS_CHANGED', entity: 'employee', entityId: e.code, detail: { from, to: input.status, effective, lastWorkingDay: input.lastWorkingDay ?? null } });
    return presentEmployee(await db.employee.findUniqueOrThrow({ where: { id: e.id }, include: employeeInclude }), auth);
  },

  async statusHistory(auth: AuthContext, id: string) {
    const e = await load(auth, id);
    const rows = await db.employeeStatusChange.findMany({ where: { employeeId: e.id }, orderBy: { createdAt: 'desc' }, include: { changedBy: { select: { email: true } } } });
    return rows.map(r => ({ from: r.fromStatus, to: r.toStatus, effectiveDate: isoDay(r.effectiveDate), reason: r.reason, changedBy: r.changedBy?.email ?? null, at: r.createdAt.toISOString() }));
  },

  /** CSV of the current list, with restricted columns blanked; the export itself is audited. */
  async exportCsv(auth: AuthContext, q: Omit<ListQuery, 'page' | 'pageSize'>, request: Request) {
    const { data } = await employeeService.list(auth, { ...q, page: 1, pageSize: 10_000 });
    const cols: [string, (e: (typeof data)[number]) => unknown][] = [
      ['Employee ID', e => e.code], ['Name', e => e.name], ['Work email', e => e.workEmail], ['Phone', e => e.phone], ['Department', e => e.department.parent ? `${e.department.parent} / ${e.department.name}` : e.department.name],
      ['Designation', e => e.designation.title], ['Grade', e => e.designation.grade], ['Manager', e => e.manager?.name], ['Location', e => e.location], ['Joined', e => e.dateOfJoining], ['Status', e => e.status],
      ['Annual CTC', e => e.annualCtc], ['Bank account', e => e.bankAccount], ['IFSC', e => e.bankIfsc], ['PAN', e => e.pan], ['UAN', e => e.uan],
    ];
    const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
    const csv = '﻿' + [cols.map(c => c[0]).join(','), ...data.map(e => cols.map(([, get]) => cell(get(e))).join(','))].join('\r\n');
    await audit({ auth, request, action: 'EXPORTED', entity: 'employee', detail: { rows: data.length, maskedGroups: data[0]?.restrictedFields ?? [] } });
    return csv;
  },
};
