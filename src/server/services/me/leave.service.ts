import 'server-only';
import { db, Prisma } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { addDays, dateOnly, istDate, isoDay, workingDays } from '../../lib/dates';
import { approvalService } from '../approval.service';
import { audit } from '../audit.service';
import type { MeContext } from './common';
import { holidaySet, num } from './common';

const MAX_DAYS = 30;
/** Sick leave may be applied after the fact, within this many days. */
const SICK_BACKDATE_DAYS = 7;
const OPEN_STATUSES = ['PENDING', 'APPROVED', 'PARTIALLY_APPROVED'] as const;

export async function balancesFor(employeeId: string, year: number) {
  const [types, ledger, pending] = await Promise.all([
    db.leaveType.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    db.leaveLedgerEntry.groupBy({ by: ['leaveTypeId', 'reason'], where: { employeeId, year }, _sum: { days: true } }),
    db.leaveRequest.groupBy({ by: ['leaveTypeId'], where: { employeeId, status: 'PENDING', fromDate: { gte: dateOnly(`${year}-01-01`), lte: dateOnly(`${year}-12-31`) } }, _sum: { days: true } }),
  ]);
  return types.map(t => {
    const rows = ledger.filter(l => l.leaveTypeId === t.id);
    const sum = (filter: (reason: string) => boolean) => rows.filter(r => filter(r.reason)).reduce((n, r) => n + (num(r._sum.days) ?? 0), 0);
    const balance = sum(() => true);
    const pendingDays = num(pending.find(p => p.leaveTypeId === t.id)?._sum.days) ?? 0;
    return {
      leaveTypeId: t.id, code: t.code, name: t.name, color: t.color,
      credited: sum(r => r !== 'LEAVE_TAKEN' && r !== 'LEAVE_CANCELLED' && r !== 'ENCASHMENT'),
      taken: -sum(r => r === 'LEAVE_TAKEN' || r === 'LEAVE_CANCELLED'),
      pending: pendingDays,
      available: balance - pendingDays,
    };
  });
}

function presentRequest(r: { id: string; fromDate: Date; toDate: Date; days: Prisma.Decimal; reason: string; status: string; createdAt: Date; leaveType: { code: string; name: string; color: string } }, chain?: { label: string; status: string; approver: string | null }[]) {
  return { id: r.id, type: r.leaveType, from: isoDay(r.fromDate), to: isoDay(r.toDate), days: num(r.days), reason: r.reason, status: r.status, submittedAt: r.createdAt.toISOString(), approval: chain ?? [] };
}

/** The approval chain with approver names, for showing progress to the requester. */
async function chains(approvalIds: string[]) {
  if (!approvalIds.length) return new Map<string, { label: string; status: string; approver: string | null }[]>();
  const steps = await db.approvalStep.findMany({
    where: { requestId: { in: approvalIds } }, orderBy: { level: 'asc' },
    select: { requestId: true, label: true, status: true, approverRoleKey: true, approver: { select: { firstName: true, lastName: true } } },
  });
  const map = new Map<string, { label: string; status: string; approver: string | null }[]>();
  for (const s of steps) {
    const list = map.get(s.requestId) ?? [];
    list.push({ label: s.label, status: s.status, approver: s.approver ? `${s.approver.firstName} ${s.approver.lastName}` : null });
    map.set(s.requestId, list);
  }
  return map;
}
export { chains as approvalChains };

export const leaveService = {
  balances: (me: MeContext, year = Number(istDate().slice(0, 4))) => balancesFor(me.employee.id, year),

  async list(me: MeContext, year?: number) {
    const where: Prisma.LeaveRequestWhereInput = { employeeId: me.employee.id, ...(year ? { fromDate: { gte: dateOnly(`${year}-01-01`), lte: dateOnly(`${year}-12-31`) } } : {}) };
    const rows = await db.leaveRequest.findMany({ where, orderBy: { fromDate: 'desc' }, take: 200, include: { leaveType: { select: { code: true, name: true, color: true } } } });
    const map = await chains(rows.map(r => r.approvalRequestId).filter((id): id is string => Boolean(id)));
    return rows.map(r => presentRequest(r, r.approvalRequestId ? map.get(r.approvalRequestId) : undefined));
  },

  async apply(me: MeContext, input: { leaveTypeCode: string; from: string; to: string; reason: string }, request: Request) {
    const today = istDate();
    const type = await db.leaveType.findUnique({ where: { code: input.leaveTypeCode } });
    if (!type || !type.isActive) throw unprocessable('Choose a valid leave type.');
    if (input.from > input.to) throw unprocessable('The end date must be on or after the start date.');
    const earliest = type.code === 'SL' ? addDays(today, -SICK_BACKDATE_DAYS) : today;
    if (input.from < earliest) throw unprocessable(type.code === 'SL' ? `Sick leave can be back-dated by up to ${SICK_BACKDATE_DAYS} days.` : 'Leave must start today or later.');
    if (input.from.slice(0, 4) !== input.to.slice(0, 4)) throw unprocessable('Split leave that crosses into a new year into two requests.');
    const days = workingDays(input.from, input.to, await holidaySet(me.employee.id, input.from, input.to));
    if (days === 0) throw unprocessable('Those dates fall entirely on weekends or holidays.');
    if (days > MAX_DAYS) throw unprocessable(`A single request can cover at most ${MAX_DAYS} working days.`);
    const overlap = await db.leaveRequest.findFirst({ where: { employeeId: me.employee.id, status: { in: [...OPEN_STATUSES] }, fromDate: { lte: dateOnly(input.to) }, toDate: { gte: dateOnly(input.from) } } });
    if (overlap) throw conflict('You already have leave booked within those dates.');
    const balance = (await balancesFor(me.employee.id, Number(input.from.slice(0, 4)))).find(b => b.leaveTypeId === type.id);
    if (!balance || days > balance.available) throw unprocessable(`Not enough ${type.name.toLowerCase()}: ${balance?.available ?? 0} day(s) available, ${days} requested.`);

    const created = await db.$transaction(async tx => {
      const leave = await tx.leaveRequest.create({ data: { employeeId: me.employee.id, leaveTypeId: type.id, fromDate: dateOnly(input.from), toDate: dateOnly(input.to), days, reason: input.reason.trim() } });
      const approval = await approvalService.create({
        workflowKey: 'leave', subjectType: 'leave_request', subjectId: leave.id, requesterEmployeeId: me.employee.id,
        summary: `${me.name} · ${type.name} · ${input.from}${input.to !== input.from ? ` to ${input.to}` : ''} (${days} day${days > 1 ? 's' : ''})`, context: { days },
      }, tx);
      return tx.leaveRequest.update({ where: { id: leave.id }, data: { approvalRequestId: approval.id }, include: { leaveType: { select: { code: true, name: true, color: true } } } });
    });
    await audit({ auth: me, request, action: 'CREATED', entity: 'leave_request', entityId: created.id, detail: { type: type.code, from: input.from, to: input.to, days } });
    const map = await chains([created.approvalRequestId!]);
    return presentRequest(created, map.get(created.approvalRequestId!));
  },

  /** Pending requests can always be withdrawn; approved ones only before they start (the days are credited back). */
  async cancel(me: MeContext, id: string, request: Request) {
    const leave = await db.leaveRequest.findFirst({ where: { id, employeeId: me.employee.id }, include: { leaveType: true } });
    if (!leave) throw notFound('Leave request');
    const today = istDate();
    if (leave.status === 'PENDING') {
      // fall through
    } else if ((leave.status === 'APPROVED' || leave.status === 'PARTIALLY_APPROVED') && isoDay(leave.fromDate) > today) {
      // fall through
    } else {
      throw conflict(leave.status === 'CANCELLED' ? 'This request is already cancelled.' : 'Only pending requests, or approved leave that hasn’t started, can be cancelled.');
    }
    await db.$transaction(async tx => {
      await tx.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
      if (leave.approvalRequestId) await approvalService.cancel(leave.approvalRequestId, tx);
      if (leave.status !== 'PENDING') {
        await tx.leaveLedgerEntry.create({ data: { employeeId: me.employee.id, leaveTypeId: leave.leaveTypeId, year: leave.fromDate.getUTCFullYear(), days: leave.days, reason: 'LEAVE_CANCELLED', leaveRequestId: id, note: 'Cancelled by employee before start' } });
      }
    });
    await audit({ auth: me, request, action: 'CANCELLED', entity: 'leave_request', entityId: id });
  },
};
