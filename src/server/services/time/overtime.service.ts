import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { addDays, dateOnly, istDate, isoDay } from '../../lib/dates';
import { approvalService } from '../approval.service';
import type { Decision } from '../approval.service';
import { audit } from '../audit.service';
import type { MeContext } from '../me/common';
import { fullName, timeScope } from './common';

const MAX_AGE_DAYS = 30;
const num = (v: { toString(): string } | null | undefined) => (v == null ? 0 : Number(v.toString()));

function present(o: { id: string; workDate: Date; hours: { toString(): string }; reason: string; status: string; approvalRequestId: string | null; paidInPeriod: string | null; createdAt: Date; shift: { code: string; name: string } | null; employee?: { id: string; code: string; firstName: string; lastName: string } }) {
  return {
    id: o.id, date: isoDay(o.workDate), hours: num(o.hours), reason: o.reason, status: o.status, approvalRequestId: o.approvalRequestId, paidInPeriod: o.paidInPeriod,
    shift: o.shift, submittedAt: o.createdAt.toISOString(), employee: o.employee ? { id: o.employee.id, code: o.employee.code, name: fullName(o.employee) } : undefined,
  };
}

export const overtimeService = {
  /** Team overtime within the caller's Time & leave scope. */
  async list(auth: AuthContext, status?: string) {
    const rows = await db.overtimeEntry.findMany({
      where: { employee: await timeScope(auth), ...(status ? { status: status as never } : {}) },
      orderBy: { workDate: 'desc' }, take: 300,
      include: { shift: { select: { code: true, name: true } }, employee: { select: { id: true, code: true, firstName: true, lastName: true } } },
    });
    const items = rows.map(present);
    const hours = (s: string) => items.filter(i => i.status === s).reduce((n, i) => n + i.hours, 0);
    return { data: items, totals: { pending: hours('PENDING'), approved: hours('APPROVED') + hours('PARTIALLY_APPROVED'), paid: items.filter(i => i.paidInPeriod).reduce((n, i) => n + i.hours, 0) } };
  },

  async mine(me: MeContext) {
    const rows = await db.overtimeEntry.findMany({ where: { employeeId: me.employee.id }, orderBy: { workDate: 'desc' }, take: 100, include: { shift: { select: { code: true, name: true } } } });
    return rows.map(present);
  },

  /** Employee logs overtime; it routes to their reporting manager. */
  async log(me: MeContext, input: { date: string; hours: number; reason: string }, request: Request) {
    const today = istDate();
    if (input.date > today) throw unprocessable('Overtime can only be logged for today or earlier.');
    if (input.date < addDays(today, -MAX_AGE_DAYS)) throw unprocessable(`Log overtime within ${MAX_AGE_DAYS} days.`);
    if (await db.overtimeEntry.findFirst({ where: { employeeId: me.employee.id, workDate: dateOnly(input.date), status: { in: ['PENDING', 'APPROVED'] } } })) {
      throw conflict('You’ve already logged overtime for that day.');
    }
    const worked = await db.attendanceRecord.findFirst({
      where: { employeeId: me.employee.id, workDate: dateOnly(input.date), clockOutAt: { not: null } },
      select: { id: true },
    });
    if (!worked) throw unprocessable('Overtime can only be logged after you have clocked out for that day.');
    const rostered = await db.rosterEntry.findUnique({ where: { employeeId_date: { employeeId: me.employee.id, date: dateOnly(input.date) } }, select: { shiftId: true } });
    const created = await db.$transaction(async tx => {
      const entry = await tx.overtimeEntry.create({ data: { employeeId: me.employee.id, workDate: dateOnly(input.date), hours: input.hours, reason: input.reason.trim(), shiftId: rostered?.shiftId ?? null } });
      const approval = await approvalService.create({ workflowKey: 'overtime', subjectType: 'overtime', subjectId: entry.id, requesterEmployeeId: me.employee.id, summary: `${me.name} · ${input.hours} h overtime on ${input.date}` }, tx);
      return tx.overtimeEntry.update({ where: { id: entry.id }, data: { approvalRequestId: approval.id }, include: { shift: { select: { code: true, name: true } } } });
    });
    await audit({ auth: me, request, action: 'CREATED', entity: 'overtime', entityId: created.id, detail: { date: input.date, hours: input.hours } });
    return present(created);
  },

  /** Convenience for the Overtime page: decides the entry's approval step. */
  async decide(auth: AuthContext, id: string, decision: Exclude<Decision, 'partial'>, remarks: string | undefined, request: Request) {
    const entry = await db.overtimeEntry.findFirst({ where: { id, employee: await timeScope(auth) }, select: { approvalRequestId: true } });
    if (!entry?.approvalRequestId) throw notFound('Overtime entry');
    return approvalService.decide(entry.approvalRequestId, auth, decision, remarks, {}, request);
  },
};
