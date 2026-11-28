import 'server-only';
import { db } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { addDays, dateOnly, istDate, isoDay } from '../../lib/dates';
import { renderPayslipPdf } from '../../lib/payslip-pdf';
import { approvalService } from '../approval.service';
import { audit } from '../audit.service';
import type { MeContext } from './common';
import { newReference, num } from './common';
import { approvalChains } from './leave.service';
import { buildPayslipDocument, workingDaysIn } from '../../../lib/payslip';
import { companyService } from '../company/company.service';
import { holidayService } from '../company/holiday.service';
import type { PayslipLines } from '../../../lib/payslip';

export const CLAIM_CATEGORIES = ['TRAVEL', 'INTERNET', 'MEALS', 'LEARNING', 'EQUIPMENT', 'OTHER'] as const;
export const LOAN_TYPES = ['SALARY_ADVANCE', 'PERSONAL_LOAN', 'RELOCATION_ADVANCE'] as const;
const MAX_CLAIM = 500_000;
const CLAIM_MAX_AGE_DAYS = 90;
const periodLabel = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The payslip as a printable document: employee details, salary days and the three-part breakdown. */
async function payslipDocument(me: MeContext, p: { period: string; lines: unknown; net: unknown }) {
  const emp = await db.employee.findUniqueOrThrow({
    where: { id: me.employee.id },
    select: { code: true, firstName: true, lastName: true, dateOfJoining: true, pan: true, uan: true, esiNumber: true, location: true, bankAccount: true, designation: { select: { title: true } }, department: { select: { name: true, parent: { select: { name: true } } } } },
  });
  const [y, m] = p.period.split('-').map(Number);
  const holidays = await db.holiday.findMany({
    where: holidayService.where(emp.location, { date: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } }),
    select: { date: true },
  });
  return buildPayslipDocument({
    period: p.period, lines: p.lines as PayslipLines, company: await companyService.letterhead(), net: num(p.net as { toString(): string }) ?? undefined,
    workingDays: workingDaysIn(p.period, holidays.map(h => isoDay(h.date))),
    employee: {
      name: `${emp.firstName} ${emp.lastName}`, code: emp.code, dateOfJoining: isoDay(emp.dateOfJoining),
      department: emp.department.parent?.name ?? emp.department.name, subDepartment: emp.department.parent ? emp.department.name : null,
      designation: emp.designation.title, pan: emp.pan, uan: emp.uan, esiNumber: emp.esiNumber, location: emp.location, paidByBank: Boolean(emp.bankAccount),
    },
  });
}

async function ownPayslip(me: MeContext, id: string) {
  const slip = await db.payslip.findFirst({ where: { id, employeeId: me.employee.id, publishedAt: { not: null } } });
  if (!slip) throw notFound('Payslip');
  return slip;
}

export const payService = {
  async payslips(me: MeContext) {
    const rows = await db.payslip.findMany({ where: { employeeId: me.employee.id, publishedAt: { not: null } }, orderBy: { period: 'desc' }, take: 36 });
    return rows.map(p => ({ id: p.id, period: p.period, label: periodLabel(p.period), payDate: isoDay(p.payDate), gross: num(p.gross), deductions: num(p.deductions), net: num(p.net) }));
  },

  async payslip(me: MeContext, id: string) {
    const p = await ownPayslip(me, id);
    return { id: p.id, period: p.period, label: periodLabel(p.period), payDate: isoDay(p.payDate), gross: num(p.gross), deductions: num(p.deductions), net: num(p.net), document: await payslipDocument(me, p) };
  },

  async payslipPdf(me: MeContext, id: string, request: Request) {
    const p = await ownPayslip(me, id);
    const doc = await payslipDocument(me, p);
    await audit({ auth: me, request, action: 'DOWNLOADED', entity: 'payslip', entityId: p.id, detail: { period: p.period } });
    return { filename: `payslip-${me.employee.code}-${p.period}.pdf`, bytes: renderPayslipPdf(doc) };
  },

  async claims(me: MeContext) {
    const rows = await db.claim.findMany({ where: { employeeId: me.employee.id }, orderBy: { createdAt: 'desc' }, take: 100 });
    const map = await approvalChains(rows.map(r => r.approvalRequestId).filter((id): id is string => Boolean(id)));
    return rows.map(c => ({ id: c.id, reference: c.reference, category: c.category, expenseDate: isoDay(c.expenseDate), amount: num(c.amount), note: c.note, status: c.status, receiptFileId: c.receiptFileId, approval: c.approvalRequestId ? map.get(c.approvalRequestId) ?? [] : [] }));
  },

  async submitClaim(me: MeContext, input: { category: (typeof CLAIM_CATEGORIES)[number]; expenseDate: string; amount: number; note: string; receiptFileId?: string }, request: Request) {
    const today = istDate();
    if (input.expenseDate > today) throw unprocessable('The expense date can’t be in the future.');
    if (input.expenseDate < addDays(today, -CLAIM_MAX_AGE_DAYS)) throw unprocessable(`Claims must be submitted within ${CLAIM_MAX_AGE_DAYS} days of the expense.`);
    if (input.amount <= 0 || input.amount > MAX_CLAIM) throw unprocessable(`Enter an amount between ₹1 and ₹${MAX_CLAIM.toLocaleString('en-IN')}.`);
    if (input.receiptFileId) {
      const file = await db.fileObject.findFirst({ where: { id: input.receiptFileId, ownerUserId: me.userId, purpose: 'claim-receipt' } });
      if (!file) throw unprocessable('Upload the receipt again; that file wasn’t found.');
      if (await db.claim.findFirst({ where: { receiptFileId: file.id } })) throw conflict('That receipt is already attached to another claim.');
    }
    const amount = Math.round(input.amount * 100) / 100;
    const created = await db.$transaction(async tx => {
      const claim = await tx.claim.create({ data: { reference: newReference('CLM'), employeeId: me.employee.id, category: input.category, expenseDate: dateOnly(input.expenseDate), amount, note: input.note.trim(), receiptFileId: input.receiptFileId ?? null } });
      const approval = await approvalService.create({ workflowKey: 'expense', subjectType: 'claim', subjectId: claim.id, requesterEmployeeId: me.employee.id, summary: `${me.name} · ${input.category.toLowerCase()} claim ${claim.reference} · ₹${amount.toLocaleString('en-IN')}`, context: { amount } }, tx);
      return tx.claim.update({ where: { id: claim.id }, data: { approvalRequestId: approval.id } });
    });
    await audit({ auth: me, request, action: 'CREATED', entity: 'claim', entityId: created.reference, detail: { amount, category: input.category } });
    return { id: created.id, reference: created.reference, status: created.status };
  },

  async loans(me: MeContext) {
    const rows = await db.loan.findMany({ where: { employeeId: me.employee.id }, orderBy: { createdAt: 'desc' } });
    return rows.map(l => ({ id: l.id, reference: l.reference, type: l.type, amount: num(l.amount), tenureMonths: l.tenureMonths, emi: num(l.emi), instalmentsPaid: l.instalmentsPaid, status: l.status, reason: l.reason }));
  },

  async requestLoan(me: MeContext, input: { type: (typeof LOAN_TYPES)[number]; amount: number; tenureMonths: number; reason: string }, request: Request) {
    const open = await db.loan.findFirst({ where: { employeeId: me.employee.id, status: 'REQUESTED' } });
    if (open) throw conflict(`You already have a request in progress (${open.reference}).`);
    const emp = await db.employee.findUniqueOrThrow({ where: { id: me.employee.id }, select: { annualCtc: true } });
    // Up to three months' CTC, or ₹2,00,000 when CTC isn't on file.
    const limit = emp.annualCtc ? Math.floor(Number(emp.annualCtc) / 4) : 200_000;
    if (input.amount <= 0 || input.amount > limit) throw unprocessable(`You can request up to ₹${limit.toLocaleString('en-IN')}.`);
    const amount = Math.round(input.amount);
    const created = await db.$transaction(async tx => {
      const loan = await tx.loan.create({ data: { reference: newReference('LN'), employeeId: me.employee.id, type: input.type, amount, tenureMonths: input.tenureMonths, reason: input.reason.trim() } });
      const approval = await approvalService.create({ workflowKey: 'loan', subjectType: 'loan', subjectId: loan.id, requesterEmployeeId: me.employee.id, summary: `${me.name} · ${input.type.replace('_', ' ').toLowerCase()} ${loan.reference} · ₹${amount.toLocaleString('en-IN')} over ${input.tenureMonths} months`, context: { amount } }, tx);
      return tx.loan.update({ where: { id: loan.id }, data: { approvalRequestId: approval.id } });
    });
    await audit({ auth: me, request, action: 'CREATED', entity: 'loan', entityId: created.reference, detail: { amount, type: input.type } });
    return { id: created.id, reference: created.reference, status: created.status };
  },

  async taxDocuments(me: MeContext) {
    const rows = await db.employeeDocument.findMany({ where: { employeeId: me.employee.id, category: 'TAX' }, orderBy: { createdAt: 'desc' } });
    return rows.map(d => ({ id: d.id, title: d.title, fileId: d.fileId, createdAt: d.createdAt.toISOString() }));
  },
};
