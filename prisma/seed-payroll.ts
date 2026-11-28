/**
 * Payroll seed: placeholder statutory rules, salary structures, everyone's compensation, the Sep–Oct
 * statutory filings (filed, totalled from the published payslips) and a draft full & final for anyone
 * serving notice. Idempotent. No payroll run is created: November is run from the Payroll run page.
 */
import type { PayslipLines } from '../src/lib/payslip';
import { workingDaysIn } from '../src/lib/payslip';
import type { Prisma, PrismaClient } from '../src/server/db/generated/client';
import { DEFAULT_STRUCTURES, defaultStructureFor } from '../src/server/payroll/defaults';
import { computeSettlement } from '../src/server/payroll/engine';
import { DEFAULT_RULES } from '../src/server/payroll/rules';

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function seedPayroll(db: PrismaClient) {
  if (!(await db.statutoryConfig.count())) {
    await db.statutoryConfig.create({ data: { effectiveFrom: d('2026-04-01'), rules: json(DEFAULT_RULES), note: 'Placeholder rules (FY 2026–27) pending the client’s confirmation', createdBy: 'Seed' } });
  }

  const structureIds = new Map<string, string>();
  for (const s of DEFAULT_STRUCTURES) {
    const row = await db.salaryStructure.upsert({ where: { name: s.name }, create: { name: s.name, grades: s.grades, department: s.department ?? null, components: json(s.components) }, update: {} });
    structureIds.set(s.name, row.id);
  }

  const employees = await db.employee.findMany({ select: { id: true, annualCtc: true, dateOfJoining: true, location: true, exitDate: true, status: true, designation: { select: { grade: true } }, department: { select: { name: true, parent: { select: { name: true } } } }, _count: { select: { compensations: true } } } });
  let compensations = 0;
  for (const e of employees) {
    if (e._count.compensations || !e.annualCtc) continue;
    const structure = defaultStructureFor(e.designation.grade, e.department.parent?.name ?? e.department.name);
    await db.employeeCompensation.create({ data: { employeeId: e.id, structureId: structureIds.get(structure)!, annualCtc: e.annualCtc, effectiveFrom: e.dateOfJoining, reason: 'Opening compensation (sample data)', createdBy: 'Seed' } });
    compensations++;
  }

  // Filings for months paid before payroll moved to this system, totalled from the published payslips.
  for (const [period, filedOn, due] of [['2026-09', '2026-10-12', '2026-10-15'], ['2026-10', '2026-11-11', '2026-11-15']] as const) {
    if (await db.statutoryFiling.findFirst({ where: { period } })) continue;
    const slips = await db.payslip.findMany({ where: { period, publishedAt: { not: null } }, select: { lines: true, employee: { select: { location: true } } } });
    const total = (match: RegExp) => slips.reduce((n, s) => n + (s.lines as PayslipLines).deductions.filter(l => match.test(l.label)).reduce((m, l) => m + l.amount, 0), 0);
    const pf = total(/provident/i);
    const pt = new Map<string, number>();
    for (const s of slips) {
      const state = s.employee.location ? DEFAULT_RULES.pt.locationState[s.employee.location] : undefined;
      const amt = (s.lines as PayslipLines).deductions.filter(l => /professional tax/i.test(l.label)).reduce((m, l) => m + l.amount, 0);
      if (state && amt) pt.set(state, (pt.get(state) ?? 0) + amt);
    }
    const ref = period.replace('-', '');
    await db.statutoryFiling.createMany({
      data: [
        { code: 'PF', name: 'PF ECR (employee + employer)', period, dueDate: d(due), amount: pf * 2, employees: slips.length, status: 'FILED', challanRef: `ECR-${ref}-0417`, filedOn: d(filedOn), filedBy: 'Sneha Pillai' },
        { code: 'TDS', name: 'TDS on salaries (challan 281)', period, dueDate: d(due.replace('-15', '-07')), amount: total(/income tax/i), employees: slips.length, status: 'FILED', challanRef: `281-${ref}-2210`, filedOn: d(filedOn.replace(/-\d\d$/, '-06')), filedBy: 'Sneha Pillai' },
        ...[...pt].map(([state, amount]) => ({ code: `PT-${state}`.slice(0, 20), name: `Professional tax · ${state}`, period, dueDate: d(due.replace('-15', '-20')), amount, status: 'FILED' as const, challanRef: `PT-${ref}`, filedOn: d(filedOn), filedBy: 'Sneha Pillai' })),
      ],
      skipDuplicates: true,
    });
  }

  // Draft full & final for anyone serving notice with a last day (Farah in the sample data).
  let settlements = 0;
  for (const e of employees.filter(x => x.status === 'NOTICE_PERIOD' && x.exitDate)) {
    if (await db.settlement.findUnique({ where: { employeeId: e.id } })) continue;
    const comp = await db.employeeCompensation.findFirst({ where: { employeeId: e.id }, orderBy: { effectiveFrom: 'desc' }, include: { structure: true } });
    if (!comp) continue;
    const lwd = iso(e.exitDate!);
    const period = lwd.slice(0, 7);
    const holidays = await db.holiday.findMany({ where: { date: { gte: d(`${period}-01`), lte: e.exitDate! }, optional: false, OR: [{ location: null }, ...(e.location ? [{ location: e.location }] : [])] }, select: { date: true } });
    const divisor = workingDaysIn(period, holidays.map(h => iso(h.date)));
    const el = await db.leaveLedgerEntry.aggregate({ where: { employeeId: e.id, year: Number(lwd.slice(0, 4)), leaveType: { code: DEFAULT_RULES.leaveEncashment.leaveCode } }, _sum: { days: true } });
    const result = computeSettlement({
      annualCtc: Number(comp.annualCtc), components: comp.structure.components as never, rules: DEFAULT_RULES, dateOfJoining: iso(e.dateOfJoining), lastWorkingDay: lwd,
      finalMonthDaysPaid: divisor, finalMonthDivisor: divisor, leaveBalance: Math.max(0, Number(el._sum.days ?? 0)), loanOutstanding: 0,
    });
    await db.settlement.create({
      data: {
        employeeId: e.id, lastWorkingDay: e.exitDate!, net: result.net, createdBy: 'Seed',
        data: json({ ...result, placeholderRules: true, inputs: { annualCtc: Number(comp.annualCtc), structure: comp.structure.name, leaveBalance: Math.max(0, Number(el._sum.days ?? 0)), loanOutstanding: 0, daysPaid: divisor, divisor } }),
        clearances: { create: [
          { key: 'MANAGER', label: 'Manager: handover complete', sortOrder: 0, done: true, doneBy: 'Seed', doneAt: new Date() },
          { key: 'IT', label: 'IT and admin: assets returned, access removed', sortOrder: 1 },
          { key: 'FINANCE', label: 'Finance: advances and claims settled', sortOrder: 2, done: true, doneBy: 'Seed', doneAt: new Date() },
          { key: 'HR', label: 'HR: exit interview and documents', sortOrder: 3 },
        ] },
      },
    });
    settlements++;
  }
  console.log(`✓ Payroll: placeholder rules, ${DEFAULT_STRUCTURES.length} structures, ${compensations} new compensation records, Sep–Oct filings, ${settlements} draft settlement(s)`);
}
