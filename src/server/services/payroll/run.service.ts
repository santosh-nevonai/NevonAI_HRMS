import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { can } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { addDays, istDate, isoDay } from '../../lib/dates';
import { computeMonth, PayrollRuleError } from '../../payroll/engine';
import type { StatutoryRules, StructureComponent } from '../../payroll/rules';
import { audit } from '../audit.service';
import { companyService } from '../company/company.service';
import { notificationService } from '../notification.service';
import type { HistoryEntry } from './common';
import { amount, compensationOn, historyEntry, num, periodBounds, rulesFor, seesPay } from './common';
import { buildPayslipDocument, workingDaysIn } from '../../../lib/payslip';
import type { PayslipLines } from '../../../lib/payslip';

export const STEPS = ['lock', 'compute', 'review', 'approve', 'disburse'] as const;
export type Step = (typeof STEPS)[number] | 'unlock';
type Status = 'DRAFT' | 'LOCKED' | 'COMPUTED' | 'REVIEWED' | 'APPROVED' | 'DISBURSED';
const FROM: Record<Step, Status[]> = {
  lock: ['DRAFT'], unlock: ['LOCKED', 'COMPUTED', 'REVIEWED'], compute: ['LOCKED', 'COMPUTED', 'REVIEWED'], review: ['COMPUTED'], approve: ['REVIEWED'], disburse: ['APPROVED'],
};
const TO: Record<Step, Status> = { lock: 'LOCKED', unlock: 'DRAFT', compute: 'COMPUTED', review: 'REVIEWED', approve: 'APPROVED', disburse: 'DISBURSED' };

/** Inputs frozen for one employee when the run is locked. */
export type FrozenEmployee = {
  employeeId: string; code: string; name: string; location: string | null; department: string;
  annualCtc: number; structureName: string; components: StructureComponent[]; compensationChangedThisPeriod: boolean;
  workingDays: number; calendarDays: number;
  outsideEmployment: { working: number; calendar: number; joinedOn: string | null; leavesOn: string | null };
  lopDates: string[]; pendingDates: string[];
  overtime: { ids: string[]; hours: number };
  claims: { ids: string[]; amount: number };
  loans: { id: string; reference: string; emi: number }[];
};
type Inputs = { frozenAt: string; rulesId: string | null; rulesEffectiveFrom: string | null; rules: StatutoryRules; employees: FrozenEmployee[] };
type Variance = { kind: string; label: string };

const asJson = (v: unknown) => v as Prisma.InputJsonValue;
const r2 = (n: number) => Math.round(n * 100) / 100;

function eachDay(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
const isWeekday = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return d !== 0 && d !== 6; };

async function loadRun(id: string) {
  const run = await db.payrollRun.findUnique({ where: { id } });
  if (!run) throw notFound('Payroll run');
  return run;
}

/** Freezes everything the calculation needs. Refuses while anyone lacks a compensation record. */
async function freezeInputs(period: string): Promise<Inputs> {
  const { first, last, firstIso, lastIso, days } = periodBounds(period);
  const today = istDate();
  const { id: rulesId, rules, effectiveFrom } = await rulesFor(period);
  const employees = await db.employee.findMany({
    where: { dateOfJoining: { lte: last }, OR: [{ status: { not: 'EXITED' } }, { exitDate: { gte: first } }] },
    orderBy: { code: 'asc' },
    select: { id: true, code: true, firstName: true, lastName: true, location: true, dateOfJoining: true, exitDate: true, department: { select: { name: true, parent: { select: { name: true } } } } },
  });
  const ids = employees.map(e => e.id);
  const [comp, compChanges, holidays, attendance, leaves, regs, overtime, claims, loans] = await Promise.all([
    compensationOn(ids, last),
    db.employeeCompensation.findMany({ where: { employeeId: { in: ids }, effectiveFrom: { gte: first, lte: last } }, select: { employeeId: true } }),
    db.holiday.findMany({ where: { date: { gte: first, lte: last }, optional: false }, select: { date: true, location: true } }),
    db.attendanceRecord.findMany({ where: { employeeId: { in: ids }, workDate: { gte: first, lte: last } }, select: { employeeId: true, workDate: true } }),
    db.leaveRequest.findMany({ where: { employeeId: { in: ids }, status: { in: ['APPROVED', 'PARTIALLY_APPROVED', 'PENDING'] }, fromDate: { lte: last }, toDate: { gte: first } }, select: { employeeId: true, fromDate: true, toDate: true, status: true, approvedDates: true } }),
    db.regularization.findMany({ where: { employeeId: { in: ids }, status: 'PENDING', workDate: { gte: first, lte: last } }, select: { employeeId: true, workDate: true } }),
    db.overtimeEntry.findMany({ where: { employeeId: { in: ids }, status: 'APPROVED', paidInPeriod: null, workDate: { lte: last } }, select: { id: true, employeeId: true, hours: true } }),
    db.claim.findMany({ where: { employeeId: { in: ids }, status: 'APPROVED', paidInPeriod: null }, select: { id: true, employeeId: true, amount: true } }),
    db.loan.findMany({ where: { employeeId: { in: ids }, status: 'ACTIVE' }, select: { id: true, reference: true, employeeId: true, amount: true, emi: true, tenureMonths: true, instalmentsPaid: true } }),
  ]);

  const missing = employees.filter(e => !comp.has(e.id));
  if (missing.length) throw unprocessable(`Add compensation for ${missing.map(e => `${e.firstName} ${e.lastName} (${e.code})`).join(', ')} before locking.`);

  const present = new Set(attendance.map(a => `${a.employeeId}|${isoDay(a.workDate)}`));
  const pendingReg = new Set(regs.map(r => `${r.employeeId}|${isoDay(r.workDate)}`));
  const onLeave = new Map<string, { approved: Set<string>; pending: Set<string> }>();
  for (const l of leaves) {
    const entry = onLeave.get(l.employeeId) ?? { approved: new Set(), pending: new Set() };
    const span = eachDay(isoDay(l.fromDate), isoDay(l.toDate));
    const dates = l.status === 'PARTIALLY_APPROVED' && Array.isArray(l.approvedDates) ? (l.approvedDates as string[]) : span;
    for (const d of dates) (l.status === 'PENDING' ? entry.pending : entry.approved).add(d);
    onLeave.set(l.employeeId, entry);
  }
  const changed = new Set(compChanges.map(c => c.employeeId));

  const frozen: FrozenEmployee[] = employees.map(e => {
    const c = comp.get(e.id)!;
    const off = new Set(holidays.filter(h => h.location === null || h.location === e.location).map(h => isoDay(h.date)));
    const workingDays = workingDaysIn(period, off);
    const joined = isoDay(e.dateOfJoining);
    const leaves = e.exitDate ? isoDay(e.exitDate) : null;
    const allDays = eachDay(firstIso, lastIso);
    const outside = allDays.filter(d => d < joined || (leaves !== null && d > leaves));
    const leave = onLeave.get(e.id);
    // Loss of pay: past working days in employment with no attendance and no approved leave. Days with pending
    // leave or regularization are not cut; they're flagged for review. Future days are assumed worked.
    const lopDates: string[] = [];
    const pendingDates: string[] = [];
    for (const d of allDays) {
      if (d >= today || !isWeekday(d) || off.has(d) || outside.includes(d)) continue;
      if (present.has(`${e.id}|${d}`) || leave?.approved.has(d)) continue;
      if (leave?.pending.has(d) || pendingReg.has(`${e.id}|${d}`)) pendingDates.push(d); else lopDates.push(d);
    }
    const ot = overtime.filter(o => o.employeeId === e.id);
    const cl = claims.filter(x => x.employeeId === e.id);
    return {
      employeeId: e.id, code: e.code, name: `${e.firstName} ${e.lastName}`, location: e.location, department: e.department.parent?.name ?? e.department.name,
      annualCtc: c.annualCtc, structureName: c.structure.name, components: c.structure.components, compensationChangedThisPeriod: changed.has(e.id),
      workingDays, calendarDays: days,
      outsideEmployment: { working: outside.filter(d => isWeekday(d) && !off.has(d)).length, calendar: outside.length, joinedOn: joined >= firstIso ? joined : null, leavesOn: leaves && leaves <= lastIso ? leaves : null },
      lopDates, pendingDates,
      overtime: { ids: ot.map(o => o.id), hours: ot.reduce((n, o) => n + num(o.hours), 0) },
      claims: { ids: cl.map(x => x.id), amount: r2(cl.reduce((n, x) => n + num(x.amount), 0)) },
      loans: loans.filter(l => l.employeeId === e.id && l.instalmentsPaid < l.tenureMonths && num(l.emi) > 0)
        .map(l => ({ id: l.id, reference: l.reference, emi: r2(Math.min(num(l.emi), num(l.amount) - num(l.emi) * l.instalmentsPaid)) })).filter(l => l.emi > 0),
    };
  });
  return { frozenAt: new Date().toISOString(), rulesId, rulesEffectiveFrom: effectiveFrom, rules, employees: frozen };
}

/** Runs the engine over frozen inputs. Reads only; `compute` writes the result. */
async function buildRegister(runId: string, period: string, inputs: Inputs) {
  const previous = await db.payrollRun.findFirst({ where: { period: { lt: period }, status: 'DISBURSED' }, orderBy: { period: 'desc' }, select: { id: true, period: true } });
  const prevNet = new Map((previous ? await db.payrollRunLine.findMany({ where: { runId: previous.id }, select: { employeeId: true, net: true } }) : []).map(l => [l.employeeId, num(l.net)]));
  const errors: string[] = [];
  const lines: Prisma.PayrollRunLineCreateManyInput[] = [];
  for (const e of inputs.employees) {
    const unpaid = e.lopDates.length + (inputs.rules.lop.divisor === 'WORKING_DAYS' ? e.outsideEmployment.working : e.outsideEmployment.calendar);
    let m;
    try {
      m = computeMonth({
        period, annualCtc: e.annualCtc, components: e.components, location: e.location, workingDays: e.workingDays, calendarDays: e.calendarDays,
        unpaidDays: unpaid, overtimeHours: e.overtime.hours, reimbursements: e.claims.amount, loanEmi: e.loans.reduce((n, l) => n + l.emi, 0),
      }, inputs.rules);
    } catch (err) {
      if (err instanceof PayrollRuleError) { errors.push(`${e.name} (${e.code}): ${err.message}`); continue; }
      throw err;
    }
    const variances: Variance[] = [];
    if (e.outsideEmployment.joinedOn) variances.push({ kind: 'joiner', label: `Joined ${e.outsideEmployment.joinedOn}` });
    if (e.outsideEmployment.leavesOn) variances.push({ kind: 'exit', label: `Last day ${e.outsideEmployment.leavesOn}` });
    if (e.lopDates.length) variances.push({ kind: 'lop', label: `Loss of pay ${e.lopDates.length} day${e.lopDates.length === 1 ? '' : 's'}` });
    if (e.pendingDates.length) variances.push({ kind: 'pending', label: `${e.pendingDates.length} day${e.pendingDates.length === 1 ? '' : 's'} pending leave or regularization (not cut)` });
    if (e.overtime.hours) variances.push({ kind: 'overtime', label: `Overtime ${e.overtime.hours} h` });
    if (e.claims.amount) variances.push({ kind: 'claims', label: `${e.claims.ids.length} claim${e.claims.ids.length === 1 ? '' : 's'} reimbursed` });
    if (e.loans.length) variances.push({ kind: 'loan', label: `Loan EMI ${e.loans.map(l => l.reference).join(', ')}` });
    if (e.compensationChangedThisPeriod) variances.push({ kind: 'revision', label: 'Salary revised this month' });
    const before = prevNet.get(e.employeeId);
    if (before !== undefined && Math.abs(before - m.net) >= 1) variances.push({ kind: 'change', label: `Net ${m.net > before ? '+' : '−'}₹${Math.abs(r2(m.net - before)).toLocaleString('en-IN')} vs ${previous!.period}` });
    lines.push({
      runId, employeeId: e.employeeId, workingDays: e.workingDays, unpaidDays: unpaid, gross: m.gross, contributions: m.contributions, deductions: m.deductions, net: m.net, employerCost: m.employerCost,
      lines: asJson(m.lines), components: asJson({ ...m.components, ptState: m.ptState, payableDays: m.payableDays, structure: e.structureName, annualCtc: e.annualCtc }), variances: asJson(variances),
    });
  }
  if (errors.length) throw unprocessable(`These employees can’t be calculated: ${errors.join('; ')}`);
  const sum = (k: 'gross' | 'contributions' | 'deductions' | 'net' | 'employerCost') => r2(lines.reduce((n, l) => n + Number(l[k]), 0));
  const comps = lines.map(l => l.components as Record<string, number | string | null>);
  const pt: Record<string, number> = {};
  for (const c of comps) if (c.ptState && Number(c.pt)) pt[String(c.ptState)] = (pt[String(c.ptState)] ?? 0) + Number(c.pt);
  const totals = {
    employees: lines.length, gross: sum('gross'), contributions: sum('contributions'), deductions: sum('deductions'), net: sum('net'), employerCost: sum('employerCost'),
    pf: { employee: comps.reduce((n, c) => n + Number(c.pfEmployee), 0), employer: comps.reduce((n, c) => n + Number(c.pfEmployer), 0) },
    esi: { employee: comps.reduce((n, c) => n + Number(c.esiEmployee), 0), employer: comps.reduce((n, c) => n + Number(c.esiEmployer), 0), employees: comps.filter(c => Number(c.esiEmployee) > 0).length },
    tds: comps.reduce((n, c) => n + Number(c.tds), 0), pt,
    variances: lines.filter(l => (l.variances as Variance[]).length > 0).length,
  };
  return { lines, totals };
}

/** Computes and writes the register for a run. */
async function compute(runId: string, period: string, inputs: Inputs) {
  const { lines, totals } = await buildRegister(runId, period, inputs);
  await db.$transaction([db.payrollRunLine.deleteMany({ where: { runId } }), db.payrollRunLine.createMany({ data: lines })]);
  return totals;
}

/** Dry run for a month: freezes inputs and computes the register in memory, writing nothing. Used by verification scripts. */
export async function dryRun(period: string) {
  const inputs = await freezeInputs(period);
  return { inputs, ...(await buildRegister('dry-run', period, inputs)) };
}

/** Ledger effects of paying the run: claims paid, overtime settled, loan instalments, statutory filings due. */
async function settle(tx: Prisma.TransactionClient, run: { id: string; period: string }, inputs: Inputs, totals: RunTotals) {
  const now = new Date();
  const claimIds = inputs.employees.flatMap(e => e.claims.ids);
  if (claimIds.length) await tx.claim.updateMany({ where: { id: { in: claimIds }, status: 'APPROVED' }, data: { status: 'PAID', paidAt: now, paidInPeriod: run.period } });
  const otIds = inputs.employees.flatMap(e => e.overtime.ids);
  if (otIds.length) await tx.overtimeEntry.updateMany({ where: { id: { in: otIds } }, data: { paidInPeriod: run.period } });
  for (const l of inputs.employees.flatMap(e => e.loans)) {
    await tx.loanInstalment.create({ data: { loanId: l.id, runId: run.id, period: run.period, amount: l.emi } });
    const loan = await tx.loan.update({ where: { id: l.id }, data: { instalmentsPaid: { increment: 1 } } });
    const repaid = await tx.loanInstalment.aggregate({ where: { loanId: l.id }, _sum: { amount: true } });
    if (loan.instalmentsPaid >= loan.tenureMonths || num(repaid._sum.amount) >= num(loan.amount) - 0.5) await tx.loan.update({ where: { id: l.id }, data: { status: 'CLOSED' } });
  }
  // Due dates are placeholders (PF and ESI on the 15th, TDS on the 7th, PT on the 20th of the next month).
  const next = periodBounds(run.period).last;
  const due = (day: number) => new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, day));
  const filings: Prisma.StatutoryFilingCreateManyInput[] = [
    { code: 'PF', name: 'PF ECR (employee + employer)', period: run.period, dueDate: due(15), amount: totals.pf.employee + totals.pf.employer, employees: totals.employees, runId: run.id },
    { code: 'TDS', name: 'TDS on salaries (challan 281)', period: run.period, dueDate: due(7), amount: totals.tds, employees: totals.employees, runId: run.id },
  ];
  if (totals.esi.employees) filings.push({ code: 'ESI', name: 'ESI contribution', period: run.period, dueDate: due(15), amount: totals.esi.employee + totals.esi.employer, employees: totals.esi.employees, runId: run.id });
  for (const [state, value] of Object.entries(totals.pt)) filings.push({ code: `PT-${state}`.slice(0, 20), name: `Professional tax · ${state}`, period: run.period, dueDate: due(20), amount: value, runId: run.id });
  await tx.statutoryFiling.createMany({ data: filings, skipDuplicates: true });
}

type RunTotals = Awaited<ReturnType<typeof compute>>;

function maskTotals(auth: AuthContext, totals: RunTotals | null) {
  if (!totals) return null;
  if (seesPay(auth)) return totals;
  return { employees: totals.employees, variances: totals.variances, gross: null, contributions: null, deductions: null, net: null, employerCost: null };
}

function present(auth: AuthContext, run: Awaited<ReturnType<typeof loadRun>>) {
  const inputs = run.inputs as Inputs | null;
  return {
    id: run.id, period: run.period, payDate: isoDay(run.payDate), status: run.status, publishedAt: run.publishedAt?.toISOString() ?? null,
    history: run.history as HistoryEntry[], totals: maskTotals(auth, run.totals as RunTotals | null),
    frozen: inputs ? { at: inputs.frozenAt, employees: inputs.employees.length, rulesEffectiveFrom: inputs.rulesEffectiveFrom, placeholderRules: inputs.rules.placeholder } : null,
  };
}

export const payrollRunService = {
  async list(auth: AuthContext) {
    const runs = await db.payrollRun.findMany({ orderBy: { period: 'desc' }, take: 24 });
    return runs.map(r => present(auth, r));
  },

  async create(auth: AuthContext, period: string, request: Request) {
    const current = istDate().slice(0, 7);
    const nextMonth = addDays(`${current}-28`, 7).slice(0, 7);
    if (period > nextMonth) throw unprocessable('You can open a run for the current or next month only.');
    if (await db.payrollRun.findUnique({ where: { period } })) throw conflict(`A ${period} run already exists.`);
    const open = await db.payrollRun.findFirst({ where: { period: { lt: period }, status: { not: 'DISBURSED' } }, select: { period: true } });
    if (open) throw conflict(`Finish the ${open.period} run first.`);
    const later = await db.payrollRun.findFirst({ where: { period: { gt: period } }, select: { period: true } });
    if (later) throw conflict(`A later run (${later.period}) already exists.`);
    const run = await db.payrollRun.create({ data: { period, payDate: periodBounds(period).last, history: asJson([historyEntry(auth, 'create')]) } });
    await audit({ auth, request, action: 'CREATED', entity: 'payroll_run', entityId: period });
    return present(auth, run);
  },

  async get(auth: AuthContext, id: string) {
    return present(auth, await loadRun(id));
  },

  /** Moves the run one step. Each step only starts from the status before it, so repeating a request is harmless. */
  async step(auth: AuthContext, id: string, step: Step, request: Request) {
    const run = await loadRun(id);
    if (!FROM[step].includes(run.status)) {
      if (run.status === TO[step]) return present(auth, run); // already done: idempotent
      throw conflict(`This run is ${run.status.toLowerCase()}; it can’t be ${step === 'unlock' ? 'unlocked' : `${step}d`} now.`);
    }
    if ((step === 'approve' || step === 'disburse') && !can(auth, 'payroll', 'approve')) throw forbidden('Approving and disbursing payroll needs payroll approval rights.');
    if (step !== 'approve' && step !== 'disburse' && !can(auth, 'payroll', 'edit')) throw forbidden();
    if (!seesPay(auth) && step !== 'lock' && step !== 'unlock') throw forbidden('Your role can’t see salaries, so it can’t compute, review or approve payroll.');
    const history = run.history as HistoryEntry[];
    if (step === 'approve' && auth.role.key !== 'SUPER_ADMIN') {
      const computedBy = [...history].reverse().find(h => h.step === 'compute')?.userId;
      if (computedBy === auth.userId) throw forbidden('Someone other than the person who computed the payroll must approve it.');
    }

    let data: Prisma.PayrollRunUpdateManyMutationInput = { status: TO[step], history: asJson([...history, historyEntry(auth, step)]) };
    if (step === 'lock') data = { ...data, inputs: asJson(await freezeInputs(run.period)) };
    if (step === 'unlock') { await db.payrollRunLine.deleteMany({ where: { runId: id } }); data = { ...data, inputs: asJson(null), totals: asJson(null) }; }
    if (step === 'compute') data = { ...data, totals: asJson(await compute(id, run.period, run.inputs as Inputs)) };

    await db.$transaction(async tx => {
      const moved = await tx.payrollRun.updateMany({ where: { id, status: run.status }, data });
      if (moved.count !== 1) throw conflict('Someone else changed this run; refresh and try again.');
      if (step === 'disburse') await settle(tx, run, run.inputs as Inputs, run.totals as RunTotals);
    });
    await audit({ auth, request, action: step.toUpperCase(), entity: 'payroll_run', entityId: run.period, detail: step === 'compute' || step === 'disburse' ? { employees: (run.inputs as Inputs | null)?.employees.length ?? null } : undefined });
    if (step === 'compute') await notificationService.toRole('HR_ADMIN', { kind: 'payroll', title: `Payroll ${run.period} computed`, body: 'Ready for review and approval.', link: '/payroll-run' });
    return present(auth, await loadRun(id));
  },

  async register(auth: AuthContext, id: string) {
    const run = await loadRun(id);
    const lines = await db.payrollRunLine.findMany({
      where: { runId: id }, orderBy: { employee: { code: 'asc' } },
      include: { employee: { select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true, parent: { select: { name: true } } } }, designation: { select: { title: true } } } } },
    });
    return {
      status: run.status,
      data: lines.map(l => ({
        employee: { id: l.employee.id, code: l.employee.code, name: `${l.employee.firstName} ${l.employee.lastName}`, designation: l.employee.designation.title, department: l.employee.department.parent?.name ?? l.employee.department.name },
        workingDays: l.workingDays, unpaidDays: num(l.unpaidDays),
        gross: amount(auth, num(l.gross)), contributions: amount(auth, num(l.contributions)), deductions: amount(auth, num(l.deductions)), net: amount(auth, num(l.net)), employerCost: amount(auth, num(l.employerCost)),
        variances: l.variances as Variance[],
      })),
    };
  },

  /** CSV of the register (amounts only for roles that can see salaries). Audited. */
  async registerCsv(auth: AuthContext, id: string, request: Request) {
    const run = await loadRun(id);
    const reg = await payrollRunService.register(auth, id);
    const cell = (v: unknown) => { let s = v === null || v === undefined ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['Code', 'Name', 'Department', 'Working days', 'Unpaid days', 'Gross', 'Contributions', 'Deductions', 'Net', 'Employer cost', 'Variances'];
    const rows = reg.data.map(r => [r.employee.code, r.employee.name, r.employee.department, r.workingDays, r.unpaidDays, r.gross ?? 'restricted', r.contributions ?? 'restricted', r.deductions ?? 'restricted', r.net ?? 'restricted', r.employerCost ?? 'restricted', r.variances.map(v => v.label).join('; ')]);
    await audit({ auth, request, action: 'EXPORTED', entity: 'payroll_register', entityId: run.period, detail: { rows: rows.length, amounts: seesPay(auth) } });
    return { filename: `payroll-register-${run.period}.csv`, body: [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n' };
  },

  /** Payslip document for one line (the payroll preview). */
  async line(auth: AuthContext, id: string, employeeId: string) {
    if (!seesPay(auth)) throw forbidden('Your role can’t see salaries.');
    const run = await loadRun(id);
    const line = await db.payrollRunLine.findUnique({ where: { runId_employeeId: { runId: id, employeeId } } });
    if (!line) throw notFound('Register line');
    const document = await documentFor(run.period, line, employeeId);
    return { period: run.period, status: run.status, published: Boolean(run.publishedAt), document, variances: line.variances as Variance[] };
  },

  /** Bank transfer file (CSV). After approval only; needs salary and bank access. Audited. */
  async bankFile(auth: AuthContext, id: string, request: Request) {
    if (!seesPay(auth) || !auth.fields.bank) throw forbidden('The bank file needs salary and bank-detail access.');
    const run = await loadRun(id);
    if (run.status !== 'APPROVED' && run.status !== 'DISBURSED') throw conflict('The bank file is available once the run is approved.');
    const lines = await db.payrollRunLine.findMany({ where: { runId: id }, orderBy: { employee: { code: 'asc' } }, include: { employee: { select: { code: true, firstName: true, lastName: true, bankAccount: true, bankIfsc: true } } } });
    const missing = lines.filter(l => !l.employee.bankAccount || !l.employee.bankIfsc).map(l => l.employee.code);
    const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s.replace(/^[=+\-@]/, "'$&"));
    const rows = lines.filter(l => l.employee.bankAccount && l.employee.bankIfsc && num(l.net) > 0)
      .map(l => [l.employee.code, `${l.employee.firstName} ${l.employee.lastName}`, l.employee.bankAccount!, l.employee.bankIfsc!, num(l.net).toFixed(2), `SALARY ${run.period}`].map(cell).join(','));
    await audit({ auth, request, action: 'DOWNLOADED', entity: 'bank_file', entityId: run.period, detail: { rows: rows.length, missingBankDetails: missing } });
    const total = lines.reduce((n, l) => n + num(l.net), 0);
    return { filename: `bank-transfer-${run.period}.csv`, body: ['Employee code,Beneficiary name,Account number,IFSC,Amount,Narration', ...rows].join('\r\n') + '\r\n', missing, total: r2(total) };
  },

  /** Publishes payslips to Me and notifies each employee. Only after disbursement; repeat calls refresh the same payslips. */
  async publish(auth: AuthContext, id: string, request: Request) {
    const run = await loadRun(id);
    if (run.status !== 'DISBURSED') throw conflict('Payslips can be published once the run is disbursed.');
    const lines = await db.payrollRunLine.findMany({ where: { runId: id } });
    const now = run.publishedAt ?? new Date();
    for (const l of lines) {
      const data = { payDate: run.payDate, gross: l.gross, deductions: r2(num(l.contributions) + num(l.deductions)), net: l.net, lines: l.lines as Prisma.InputJsonValue, publishedAt: now };
      await db.payslip.upsert({ where: { employeeId_period: { employeeId: l.employeeId, period: run.period } }, create: { employeeId: l.employeeId, period: run.period, ...data }, update: data });
    }
    const first = !run.publishedAt;
    if (first) {
      await db.payrollRun.update({ where: { id }, data: { publishedAt: now, history: asJson([...(run.history as HistoryEntry[]), historyEntry(auth, 'publish')]) } });
      for (const l of lines) await notificationService.toEmployee(l.employeeId, { kind: 'payslip', title: `Your payslip for ${run.period} is ready`, link: '/pay' });
    }
    await audit({ auth, request, action: 'PUBLISHED', entity: 'payslips', entityId: run.period, detail: { count: lines.length, first } });
    return { published: lines.length, publishedAt: now.toISOString() };
  },
};

/** Builds the printable payslip for a register line (shared with the Me payslip view). */
export async function documentFor(period: string, line: { lines: unknown; net: unknown; workingDays: number }, employeeId: string) {
  const emp = await db.employee.findUniqueOrThrow({
    where: { id: employeeId },
    select: { code: true, firstName: true, lastName: true, dateOfJoining: true, pan: true, uan: true, esiNumber: true, location: true, bankAccount: true, designation: { select: { title: true } }, department: { select: { name: true, parent: { select: { name: true } } } } },
  });
  return buildPayslipDocument({
    period, lines: line.lines as PayslipLines, net: num(line.net as number), workingDays: line.workingDays, company: await companyService.letterhead(),
    employee: {
      name: `${emp.firstName} ${emp.lastName}`, code: emp.code, dateOfJoining: isoDay(emp.dateOfJoining), department: emp.department.parent?.name ?? emp.department.name,
      subDepartment: emp.department.parent ? emp.department.name : null, designation: emp.designation.title, pan: emp.pan, uan: emp.uan, esiNumber: emp.esiNumber, location: emp.location, paidByBank: Boolean(emp.bankAccount),
    },
  });
}

