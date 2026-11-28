import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { computeMonth, ctcBreakup, PayrollRuleError } from '../../payroll/engine';
import type { StatutoryRules, StructureComponent } from '../../payroll/rules';
import { audit } from '../audit.service';
import { amount, compensationOn, num, parseComponents, rulesFor, seesPay } from './common';
import { workingDaysIn } from '../../../lib/payslip';

const asJson = (v: unknown) => v as Prisma.InputJsonValue;

export const payrollConfigService = {
  /* ── Statutory rules ── */
  async rules(period = istDate().slice(0, 7)) {
    const current = await rulesFor(period);
    const versions = await db.statutoryConfig.findMany({ orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }], take: 20, select: { id: true, effectiveFrom: true, note: true, createdBy: true, createdAt: true } });
    return { ...current, versions: versions.map(v => ({ id: v.id, effectiveFrom: isoDay(v.effectiveFrom), note: v.note, createdBy: v.createdBy, createdAt: v.createdAt.toISOString() })) };
  },

  /** Saves a new version; past versions stay so earlier runs can be explained. Runs already locked keep the rules they froze. */
  async saveRules(auth: AuthContext, input: { effectiveFrom: string; note: string; rules: StatutoryRules }, request: Request) {
    const firstOfMonth = `${istDate().slice(0, 7)}-01`;
    if (input.effectiveFrom < firstOfMonth) throw unprocessable('Rules can take effect from the current month onwards; earlier months may already be paid.');
    if (!input.effectiveFrom.endsWith('-01')) throw unprocessable('Rules take effect from the first day of a month.');
    const locked = await db.payrollRun.findFirst({ where: { period: { gte: input.effectiveFrom.slice(0, 7) }, status: { notIn: ['DRAFT'] } }, select: { period: true } });
    if (locked) throw conflict(`The ${locked.period} payroll run is already locked. Unlock it first, or choose a later month.`);
    const row = await db.statutoryConfig.create({ data: { effectiveFrom: dateOnly(input.effectiveFrom), note: input.note.trim(), rules: asJson(input.rules), createdBy: auth.name } });
    await audit({ auth, request, action: 'UPDATED', entity: 'statutory_config', entityId: row.id, detail: { effectiveFrom: input.effectiveFrom, note: input.note, placeholder: input.rules.placeholder } });
    return payrollConfigService.rules(input.effectiveFrom.slice(0, 7));
  },

  /* ── Salary structures ── */
  async structures(includeInactive = false) {
    const rows = await db.salaryStructure.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { name: 'asc' }, include: { _count: { select: { compensations: true } } } });
    const today = dateOnly(istDate());
    const current = await db.employeeCompensation.findMany({ where: { effectiveFrom: { lte: today } }, orderBy: [{ employeeId: 'asc' }, { effectiveFrom: 'desc' }], distinct: ['employeeId'], select: { structureId: true } });
    const holders = new Map<string, number>();
    for (const c of current) holders.set(c.structureId, (holders.get(c.structureId) ?? 0) + 1);
    return rows.map(s => ({ id: s.id, name: s.name, grades: s.grades, department: s.department, isActive: s.isActive, components: parseComponents(s.components), employees: holders.get(s.id) ?? 0 }));
  },

  async saveStructure(auth: AuthContext, id: string | null, input: { name: string; grades: string[]; department?: string | null; components: StructureComponent[]; isActive?: boolean }, request: Request) {
    const name = input.name.trim();
    if (await db.salaryStructure.findFirst({ where: { name, NOT: id ? { id } : undefined } })) throw conflict('A structure with that name already exists.');
    // A structure must work for the CTCs of the people on it.
    if (id) {
      const people = await db.employeeCompensation.findMany({ where: { structureId: id }, orderBy: { effectiveFrom: 'desc' }, distinct: ['employeeId'], select: { annualCtc: true } });
      const { rules } = await rulesFor(istDate().slice(0, 7));
      for (const p of people) {
        try { ctcBreakup(num(p.annualCtc), input.components, rules); } catch (e) { if (e instanceof PayrollRuleError) throw unprocessable(`Someone on this structure earns ₹${num(p.annualCtc).toLocaleString('en-IN')} a year: ${e.message}`); throw e; }
      }
      if (input.isActive === false && people.length) throw conflict('People are paid on this structure; move them to another structure before deactivating it.');
    }
    const data = { name, grades: [...new Set(input.grades.map(g => g.trim().toUpperCase()).filter(Boolean))], department: input.department?.trim() || null, components: asJson(input.components), isActive: input.isActive ?? true };
    const s = id ? await db.salaryStructure.update({ where: { id }, data }).catch(() => { throw notFound('Structure'); }) : await db.salaryStructure.create({ data });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'salary_structure', entityId: s.id, detail: { name, components: input.components.map(c => c.code) } });
    return { id: s.id };
  },

  /** CTC breakup and an estimated month (no LOP, no extras) for a structure and CTC. */
  async preview(input: { structureId?: string; components?: StructureComponent[]; annualCtc: number; location?: string | null }) {
    const components = input.components ?? parseComponents((await db.salaryStructure.findUnique({ where: { id: input.structureId ?? '' } }))?.components);
    if (!components.length) throw notFound('Structure');
    const period = istDate().slice(0, 7);
    const { rules } = await rulesFor(period);
    try {
      const b = ctcBreakup(input.annualCtc, components, rules);
      const working = workingDaysIn(period);
      const m = computeMonth({ period, annualCtc: input.annualCtc, components, location: input.location ?? null, workingDays: working, calendarDays: 30, unpaidDays: 0, overtimeHours: 0, reimbursements: 0, loanEmi: 0 }, rules);
      return { monthlyCtc: b.monthlyCtc, earnings: b.earnings, employer: b.employer, gross: b.gross, esiApplicable: b.esiApplicable, deductions: m.lines.deductions, net: m.net, placeholder: rules.placeholder };
    } catch (e) {
      if (e instanceof PayrollRuleError) throw unprocessable(e.message);
      throw e;
    }
  },

  /* ── Employee compensation ── */
  async compensationList(auth: AuthContext) {
    const employees = await db.employee.findMany({ where: { status: { not: 'EXITED' } }, orderBy: { code: 'asc' }, select: { id: true, code: true, firstName: true, lastName: true, designation: { select: { grade: true, title: true } }, department: { select: { name: true, parent: { select: { name: true } } } } } });
    const map = await compensationOn(employees.map(e => e.id), dateOnly(istDate()));
    return employees.map(e => {
      const c = map.get(e.id);
      return { id: e.id, code: e.code, name: `${e.firstName} ${e.lastName}`, grade: e.designation.grade, designation: e.designation.title, department: e.department.parent?.name ?? e.department.name, structure: c?.structure.name ?? null, annualCtc: c ? amount(auth, c.annualCtc) : null, effectiveFrom: c?.effectiveFrom ?? null };
    });
  },

  async compensationHistory(auth: AuthContext, employeeId: string) {
    const emp = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
    if (!emp) throw notFound('Employee');
    const rows = await db.employeeCompensation.findMany({ where: { employeeId }, orderBy: { effectiveFrom: 'desc' }, include: { structure: { select: { id: true, name: true } } } });
    if (seesPay(auth)) await audit({ auth, action: 'VIEWED_SENSITIVE', entity: 'compensation', entityId: employeeId });
    return rows.map(r => ({ id: r.id, effectiveFrom: isoDay(r.effectiveFrom), annualCtc: amount(auth, num(r.annualCtc)), structure: r.structure, reason: r.reason, createdBy: r.createdBy, createdAt: r.createdAt.toISOString() }));
  },

  /** Records a revision. Effective dates in months already locked or paid are refused. */
  async reviseCompensation(auth: AuthContext, employeeId: string, input: { annualCtc: number; structureId: string; effectiveFrom: string; reason: string }, request: Request) {
    if (!seesPay(auth)) throw forbidden('Your role can’t see salaries, so it can’t change them.');
    const emp = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true, status: true, dateOfJoining: true } });
    if (!emp || emp.status === 'EXITED') throw notFound('Employee');
    if (input.effectiveFrom < isoDay(emp.dateOfJoining)) throw unprocessable('The effective date can’t be before the date of joining.');
    const closed = await db.payrollRun.findFirst({ where: { period: { gte: input.effectiveFrom.slice(0, 7) }, status: { not: 'DRAFT' } }, select: { period: true } });
    if (closed) throw conflict(`The ${closed.period} payroll is already locked; choose an effective date after it.`);
    const structure = await db.salaryStructure.findUnique({ where: { id: input.structureId } });
    if (!structure?.isActive) throw unprocessable('Choose an active salary structure.');
    const { rules } = await rulesFor(input.effectiveFrom.slice(0, 7));
    try { ctcBreakup(input.annualCtc, parseComponents(structure.components), rules); } catch (e) { if (e instanceof PayrollRuleError) throw unprocessable(e.message); throw e; }
    await db.$transaction(async tx => {
      await tx.employeeCompensation.upsert({
        where: { employeeId_effectiveFrom: { employeeId, effectiveFrom: dateOnly(input.effectiveFrom) } },
        create: { employeeId, structureId: structure.id, annualCtc: input.annualCtc, effectiveFrom: dateOnly(input.effectiveFrom), reason: input.reason.trim(), createdBy: auth.name },
        update: { structureId: structure.id, annualCtc: input.annualCtc, reason: input.reason.trim(), createdBy: auth.name },
      });
      // Keep the employee record's CTC (shown in Workforce) in step once the revision is in force.
      if (input.effectiveFrom <= istDate()) await tx.employee.update({ where: { id: employeeId }, data: { annualCtc: input.annualCtc } });
    });
    await audit({ auth, request, action: 'UPDATED', entity: 'compensation', entityId: employeeId, detail: { effectiveFrom: input.effectiveFrom, structure: structure.name, reason: input.reason } });
    return payrollConfigService.compensationHistory(auth, employeeId);
  },
};
