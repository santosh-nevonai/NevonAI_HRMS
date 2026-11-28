import 'server-only';
import type { Prisma } from '../db/generated/client';
import { unprocessable } from '../http';
import { dateOnly, isoDay, istInstant } from '../lib/dates';

export type FinalStatus = 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED';
/** Subjects whose dates can be partly approved. */
export const PARTIAL_SUBJECTS = new Set(['leave_request']);

/**
 * What a finished approval does to the thing being approved. Runs inside the same transaction as the
 * final decision, so a request is never "approved" without its effect (or vice versa).
 */
export async function applyOutcome(tx: Prisma.TransactionClient, subjectType: string, subjectId: string, status: FinalStatus, approvedDates: string[] | null) {
  switch (subjectType) {
    case 'leave_request': {
      const leave = await tx.leaveRequest.findUniqueOrThrow({ where: { id: subjectId } });
      if (status === 'REJECTED') { await tx.leaveRequest.update({ where: { id: subjectId }, data: { status: 'REJECTED' } }); return; }
      const days = status === 'PARTIALLY_APPROVED' && approvedDates ? approvedDates.length : Number(leave.days);
      await tx.leaveRequest.update({
        where: { id: subjectId },
        data: { status, approvedDays: days, approvedDates: status === 'PARTIALLY_APPROVED' ? (approvedDates as Prisma.InputJsonValue) : undefined },
      });
      if (days > 0) {
        await tx.leaveLedgerEntry.create({ data: { employeeId: leave.employeeId, leaveTypeId: leave.leaveTypeId, year: leave.fromDate.getUTCFullYear(), days: -days, reason: 'LEAVE_TAKEN', leaveRequestId: leave.id } });
      }
      return;
    }
    case 'regularization': {
      const reg = await tx.regularization.findUniqueOrThrow({ where: { id: subjectId } });
      if (status === 'REJECTED') { await tx.regularization.update({ where: { id: subjectId }, data: { status: 'REJECTED' } }); return; }
      await tx.regularization.update({ where: { id: subjectId }, data: { status: 'APPROVED' } });
      // Correct (or create) that day's attendance from the requested times; WFH without times counts as a standard day.
      const day = isoDay(reg.workDate);
      const inAt = reg.requestedIn ? istInstant(day, reg.requestedIn) : null;
      const outAt = reg.requestedOut ? istInstant(day, reg.requestedOut) : null;
      const existing = await tx.attendanceRecord.findFirst({ where: { employeeId: reg.employeeId, workDate: dateOnly(day) }, orderBy: { clockInAt: 'asc' } });
      if (existing) {
        await tx.attendanceRecord.update({ where: { id: existing.id }, data: { clockInAt: inAt ?? existing.clockInAt, clockOutAt: outAt ?? existing.clockOutAt, source: 'REGULARIZED' } });
      } else {
        await tx.attendanceRecord.create({ data: { employeeId: reg.employeeId, workDate: dateOnly(day), clockInAt: inAt ?? istInstant(day, '09:00'), clockOutAt: outAt ?? istInstant(day, '18:00'), source: 'REGULARIZED' } });
      }
      return;
    }
    case 'claim':
      await tx.claim.update({ where: { id: subjectId }, data: { status: status === 'REJECTED' ? 'REJECTED' : 'APPROVED' } });
      return;
    case 'loan': {
      if (status === 'REJECTED') { await tx.loan.update({ where: { id: subjectId }, data: { status: 'REJECTED' } }); return; }
      const loan = await tx.loan.findUniqueOrThrow({ where: { id: subjectId } });
      await tx.loan.update({ where: { id: subjectId }, data: { status: 'ACTIVE', emi: Math.round((Number(loan.amount) / loan.tenureMonths) * 100) / 100 } });
      return;
    }
    case 'overtime':
      await tx.overtimeEntry.update({ where: { id: subjectId }, data: { status: status === 'REJECTED' ? 'REJECTED' : 'APPROVED' } });
      return;
    default:
      throw new Error(`No approval outcome registered for "${subjectType}"`);
  }
}

/** Validates dates chosen in a partial approval against the subject; returns them sorted. */
export async function validatePartialDates(tx: Prisma.TransactionClient, subjectType: string, subjectId: string, dates: string[] | undefined) {
  if (!PARTIAL_SUBJECTS.has(subjectType)) throw unprocessable('Partial approval only applies to leave requests.');
  if (!dates?.length) throw unprocessable('Choose the dates to approve.');
  const leave = await tx.leaveRequest.findUniqueOrThrow({ where: { id: subjectId } });
  const from = isoDay(leave.fromDate), to = isoDay(leave.toDate);
  const unique = [...new Set(dates)].sort();
  if (unique.some(d => d < from || d > to || [0, 6].includes(dateOnly(d).getUTCDay()))) throw unprocessable('Approved dates must be working days within the request.');
  if (unique.length >= Number(leave.days)) throw unprocessable('That’s every day; approve the request in full instead.');
  return unique;
}
