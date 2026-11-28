import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { can, scopeOf } from '../../auth/permissions';
import { OVERRIDE_ROLES } from '../../auth/guard';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { isoDay } from '../../lib/dates';
import { renderPdf } from '../../lib/simple-pdf';
import type { PdfLine } from '../../lib/simple-pdf';
import { computeSettlement, PayrollRuleError } from '../../payroll/engine';
import type { SettlementLine } from '../../payroll/engine';
import { audit } from '../audit.service';
import { companyService } from '../company/company.service';
import { balancesFor } from '../me/leave.service';
import { amount, compensationOn, num, periodBounds, rulesFor, seesPay } from './common';
import { workingDaysIn } from '../../../lib/payslip';

const CLEARANCES = [
  { key: 'MANAGER', label: 'Manager: handover complete' },
  { key: 'IT', label: 'IT and admin: assets returned, access removed' },
  { key: 'FINANCE', label: 'Finance: advances and claims settled' },
  { key: 'HR', label: 'HR: exit interview and documents' },
] as const;
type ClearanceKey = (typeof CLEARANCES)[number]['key'];
type Data = { payable: SettlementLine[]; recoveries: SettlementLine[]; yearsOfService: number; gratuityEligible: boolean; inputs: Record<string, unknown>; placeholderRules: boolean };

const asJson = (v: unknown) => v as Prisma.InputJsonValue;
const isWeekday = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return d !== 0 && d !== 6; };

/** Works out the settlement from current records (compensation, leave balance, loans) and the rules in force on the last day. */
async function calculate(employeeId: string) {
  const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, status: true, dateOfJoining: true, exitDate: true, location: true } });
  if (!emp.exitDate) throw unprocessable('Record the last working day (serve notice in Workforce) before creating the settlement.');
  const lwd = isoDay(emp.exitDate);
  const period = lwd.slice(0, 7);
  const { rules } = await rulesFor(period);
  const comp = (await compensationOn([employeeId], emp.exitDate)).get(employeeId);
  if (!comp) throw unprocessable('This employee has no compensation record.');
  const { first, firstIso } = periodBounds(period);
  const holidays = await db.holiday.findMany({ where: { date: { gte: first, lte: emp.exitDate }, optional: false, OR: [{ location: null }, ...(emp.location ? [{ location: emp.location }] : [])] }, select: { date: true } });
  const off = new Set(holidays.map(h => isoDay(h.date)));
  const start = isoDay(emp.dateOfJoining) > firstIso ? isoDay(emp.dateOfJoining) : firstIso;
  let worked = 0;
  for (let d = new Date(`${start}T00:00:00Z`); d.toISOString().slice(0, 10) <= lwd; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (rules.lop.divisor === 'WORKING_DAYS' ? isWeekday(iso) && !off.has(iso) : true) worked++;
  }
  const allHolidays = await db.holiday.findMany({ where: { date: { gte: first, lte: periodBounds(period).last }, optional: false, OR: [{ location: null }, ...(emp.location ? [{ location: emp.location }] : [])] }, select: { date: true } });
  const divisor = rules.lop.divisor === 'WORKING_DAYS' ? workingDaysIn(period, allHolidays.map(h => isoDay(h.date))) : rules.lop.divisor === 'CALENDAR_DAYS' ? periodBounds(period).days : 30;
  const balances = await balancesFor(employeeId, Number(lwd.slice(0, 4)));
  const leaveBalance = Math.max(0, balances.find(b => b.code === rules.leaveEncashment.leaveCode)?.available ?? 0);
  const loans = await db.loan.findMany({ where: { employeeId, status: 'ACTIVE' }, include: { instalments: { select: { amount: true } } } });
  const loanOutstanding = loans.reduce((n, l) => {
    const repaid = l.instalments.reduce((s, i) => s + num(i.amount), 0) + Math.max(0, l.instalmentsPaid - l.instalments.length) * num(l.emi);
    return n + Math.max(0, num(l.amount) - repaid);
  }, 0);
  try {
    const result = computeSettlement({ annualCtc: comp.annualCtc, components: comp.structure.components, rules, dateOfJoining: isoDay(emp.dateOfJoining), lastWorkingDay: lwd, finalMonthDaysPaid: Math.min(worked, divisor), finalMonthDivisor: divisor, leaveBalance, loanOutstanding });
    const data: Data = { ...result, placeholderRules: rules.placeholder, inputs: { annualCtc: comp.annualCtc, structure: comp.structure.name, leaveBalance, loanOutstanding, daysPaid: Math.min(worked, divisor), divisor } };
    return { lwd, data, net: result.net };
  } catch (e) {
    if (e instanceof PayrollRuleError) throw unprocessable(e.message);
    throw e;
  }
}

/** Who may sign off each clearance. */
async function mayClear(auth: AuthContext, key: ClearanceKey, employeeId: string) {
  if (OVERRIDE_ROLES.has(auth.role.key)) return true;
  switch (key) {
    case 'MANAGER': {
      const emp = await db.employee.findUnique({ where: { id: employeeId }, select: { managerId: true } });
      return Boolean(auth.employee && emp?.managerId === auth.employee.id);
    }
    case 'IT':
    case 'HR': return can(auth, 'employees', 'edit') && scopeOf(auth, 'employees') === 'Organization';
    case 'FINANCE': return can(auth, 'payroll', 'approve');
  }
}

async function heldAssets(employeeId: string) {
  return db.assetAssignment.findMany({ where: { employeeId, returnedOn: null }, select: { asset: { select: { tag: true, type: true } } } });
}

async function present(auth: AuthContext, id: string) {
  const s = await db.settlement.findUnique({
    where: { id },
    include: { clearances: { orderBy: { sortOrder: 'asc' } }, employee: { select: { id: true, code: true, firstName: true, lastName: true, status: true, dateOfJoining: true, exitReason: true, managerId: true, designation: { select: { title: true } }, department: { select: { name: true } } } } },
  });
  if (!s) throw notFound('Settlement');
  const data = s.data as Data;
  const show = seesPay(auth);
  const assets = await heldAssets(s.employeeId);
  const clearances = await Promise.all(s.clearances.map(async c => ({
    key: c.key, label: c.label, done: c.done, note: c.note, doneBy: c.doneBy, doneAt: c.doneAt?.toISOString() ?? null,
    canChange: s.status === 'DRAFT' && await mayClear(auth, c.key as ClearanceKey, s.employeeId),
    blocker: c.key === 'IT' && !c.done && assets.length ? `Still held: ${assets.map(a => `${a.asset.type} ${a.asset.tag}`).join(', ')}` : null,
  })));
  return {
    id: s.id, status: s.status, lastWorkingDay: isoDay(s.lastWorkingDay), createdBy: s.createdBy, approvedBy: s.approvedBy, approvedAt: s.approvedAt?.toISOString() ?? null, updatedAt: s.updatedAt.toISOString(),
    employee: { id: s.employee.id, code: s.employee.code, name: `${s.employee.firstName} ${s.employee.lastName}`, designation: s.employee.designation.title, department: s.employee.department.name, status: s.employee.status, dateOfJoining: isoDay(s.employee.dateOfJoining), exitReason: s.employee.exitReason },
    payable: data.payable.map(l => ({ ...l, amount: amount(auth, l.amount) })), recoveries: data.recoveries.map(l => ({ ...l, amount: amount(auth, l.amount) })),
    net: amount(auth, num(s.net)), yearsOfService: data.yearsOfService, gratuityEligible: data.gratuityEligible, placeholderRules: data.placeholderRules,
    inputs: show ? data.inputs : null, clearances, canApprove: s.status === 'DRAFT' && can(auth, 'payroll', 'approve') && clearances.every(c => c.done),
  };
}

export const settlementService = {
  async list(auth: AuthContext) {
    const rows = await db.settlement.findMany({ orderBy: { lastWorkingDay: 'asc' }, include: { employee: { select: { id: true, code: true, firstName: true, lastName: true } }, clearances: { select: { done: true } } } });
    const candidates = await db.employee.findMany({ where: { status: { in: ['NOTICE_PERIOD', 'EXITED'] }, exitDate: { not: null }, settlement: null }, orderBy: { exitDate: 'asc' }, select: { id: true, code: true, firstName: true, lastName: true, exitDate: true, status: true } });
    return {
      data: rows.map(s => ({ id: s.id, status: s.status, lastWorkingDay: isoDay(s.lastWorkingDay), employee: { id: s.employee.id, code: s.employee.code, name: `${s.employee.firstName} ${s.employee.lastName}` }, net: amount(auth, num(s.net)), clearances: { done: s.clearances.filter(c => c.done).length, total: s.clearances.length } })),
      candidates: candidates.map(c => ({ id: c.id, code: c.code, name: `${c.firstName} ${c.lastName}`, lastWorkingDay: isoDay(c.exitDate!), status: c.status })),
    };
  },

  get: present,

  async create(auth: AuthContext, employeeId: string, request: Request) {
    const emp = await db.employee.findUnique({ where: { id: employeeId }, select: { status: true, settlement: { select: { id: true } } } });
    if (!emp) throw notFound('Employee');
    if (emp.settlement) throw conflict('A settlement already exists for this employee.');
    if (emp.status !== 'NOTICE_PERIOD' && emp.status !== 'EXITED') throw unprocessable('Settlements are for people serving notice or who have left.');
    const calc = await calculate(employeeId);
    const s = await db.settlement.create({
      data: { employeeId, lastWorkingDay: new Date(`${calc.lwd}T00:00:00Z`), data: asJson(calc.data), net: calc.net, createdBy: auth.name, clearances: { create: CLEARANCES.map((c, i) => ({ key: c.key, label: c.label, sortOrder: i })) } },
    });
    await audit({ auth, request, action: 'CREATED', entity: 'settlement', entityId: s.id, detail: { employeeId } });
    return present(auth, s.id);
  },

  /** Recalculates a draft from current records (e.g. after the last day, leave or loans change). */
  async recalculate(auth: AuthContext, id: string, request: Request) {
    const s = await db.settlement.findUnique({ where: { id } });
    if (!s) throw notFound('Settlement');
    if (s.status !== 'DRAFT') throw conflict('Only a draft settlement can be recalculated.');
    const calc = await calculate(s.employeeId);
    const done = await db.settlement.updateMany({ where: { id, status: 'DRAFT' }, data: { lastWorkingDay: new Date(`${calc.lwd}T00:00:00Z`), data: asJson(calc.data), net: calc.net } });
    if (!done.count) throw conflict('Someone else changed this settlement; refresh and try again.');
    await audit({ auth, request, action: 'RECALCULATED', entity: 'settlement', entityId: id });
    return present(auth, id);
  },

  async setClearance(auth: AuthContext, id: string, key: string, input: { done: boolean; note?: string }, request: Request) {
    const s = await db.settlement.findUnique({ where: { id }, include: { clearances: true } });
    if (!s) throw notFound('Settlement');
    const c = s.clearances.find(x => x.key === key);
    if (!c) throw notFound('Clearance');
    if (s.status !== 'DRAFT') throw conflict('Clearances can’t change after the settlement is approved.');
    if (!(await mayClear(auth, key as ClearanceKey, s.employeeId))) throw forbidden('This clearance belongs to another team.');
    if (key === 'IT' && input.done) {
      const assets = await heldAssets(s.employeeId);
      if (assets.length) throw conflict(`Assets are still with the employee: ${assets.map(a => a.asset.tag).join(', ')}. Mark them returned in Assets first.`);
    }
    await db.settlementClearance.update({ where: { id: c.id }, data: { done: input.done, note: input.note?.trim() ?? c.note, doneBy: input.done ? auth.name : null, doneAt: input.done ? new Date() : null } });
    await audit({ auth, request, action: input.done ? 'CLEARED' : 'REOPENED', entity: 'settlement_clearance', entityId: `${id}:${key}` });
    return present(auth, id);
  },

  async approve(auth: AuthContext, id: string, request: Request) {
    if (!seesPay(auth)) throw forbidden('Your role can’t see salaries, so it can’t approve settlements.');
    const s = await db.settlement.findUnique({ where: { id }, include: { clearances: true } });
    if (!s) throw notFound('Settlement');
    if (s.status !== 'DRAFT') throw conflict('This settlement is already approved.');
    const open = s.clearances.filter(c => !c.done);
    if (open.length) throw conflict(`Clearances still open: ${open.map(c => c.label.split(':')[0]).join(', ')}.`);
    const done = await db.settlement.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'APPROVED', approvedBy: auth.name, approvedAt: new Date() } });
    if (!done.count) throw conflict('Someone else changed this settlement; refresh and try again.');
    await audit({ auth, request, action: 'APPROVED', entity: 'settlement', entityId: id, detail: { net: num(s.net) } });
    return present(auth, id);
  },

  async statement(auth: AuthContext, id: string, request: Request) {
    if (!seesPay(auth)) throw forbidden('Your role can’t see salaries.');
    const v = await present(auth, id);
    const company = await companyService.letterhead();
    const rupees = (n: number | null) => `Rs. ${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const row = (label: string, value: number | null, bold = false): PdfLine[] => [{ text: label, bold }, { text: rupees(value), align: 'right', bold }];
    const rows: PdfLine[][] = [
      [{ text: company.name, size: 15, bold: true }], ...company.addressLines.map(l => [{ text: l, size: 9 }]),
      [{ text: `Full & final settlement${v.status === 'DRAFT' ? ' (draft)' : ''}`, size: 13, bold: true, gapBefore: 14 }],
      [{ text: `${v.employee.name} (${v.employee.code}) - ${v.employee.designation}, ${v.employee.department}`, gapBefore: 6 }],
      [{ text: `Joined ${v.employee.dateOfJoining} - last working day ${v.lastWorkingDay} - ${v.yearsOfService} years of service` }],
      [{ text: 'Payable', bold: true, size: 11, gapBefore: 14 }], ...v.payable.map(l => row(l.note ? `${l.label} (${l.note})` : l.label, l.amount)),
      [{ text: 'Recoveries', bold: true, size: 11, gapBefore: 14 }], ...(v.recoveries.length ? v.recoveries.map(l => row(l.label, l.amount)) : [[{ text: 'None' }]]),
      [{ text: 'Net settlement', bold: true, size: 12, gapBefore: 14 }, { text: rupees(v.net), align: 'right', bold: true, size: 12 }],
      [{ text: v.gratuityEligible ? 'Gratuity included.' : 'Gratuity not applicable: under the minimum years of service.', size: 9, gapBefore: 10 }],
      [{ text: 'Clearances', bold: true, size: 11, gapBefore: 14 }], ...v.clearances.map(c => [{ text: `${c.done ? '[x]' : '[ ]'} ${c.label}${c.doneBy ? ` - ${c.doneBy}` : ''}`, size: 9 }]),
      [{ text: v.approvedBy ? `Approved by ${v.approvedBy} on ${v.approvedAt!.slice(0, 10)}.` : 'Not yet approved.', size: 9, gapBefore: 12 }],
      ...(v.placeholderRules ? [[{ text: 'Calculated with placeholder statutory rules pending the client\'s confirmation.', size: 8, gapBefore: 8 }]] : []),
    ];
    await audit({ auth, request, action: 'DOWNLOADED', entity: 'settlement_statement', entityId: id });
    return { filename: `settlement-${v.employee.code}.pdf`, bytes: renderPdf(rows) };
  },
};
