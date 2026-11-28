import 'server-only';
import { db } from '../../db/client';
import { conflict, unprocessable } from '../../http';
import { addDays, dateOnly, istDate, isoDay } from '../../lib/dates';
import { approvalService } from '../approval.service';
import { audit } from '../audit.service';
import type { MeContext } from './common';
import { approvalChains } from './leave.service';

export const MONTHLY_LIMIT = 3;
const MAX_AGE_DAYS = 30;
const KIND_LABEL = { MISSED_PUNCH: 'Missed punch', WRONG_TIME: 'Wrong in/out time', WORK_FROM_HOME: 'Work from home' } as const;
export type RegularizationKind = keyof typeof KIND_LABEL;

async function countInMonth(employeeId: string, month: string) {
  return db.regularization.count({
    where: { employeeId, status: { in: ['PENDING', 'APPROVED', 'PARTIALLY_APPROVED'] }, workDate: { gte: dateOnly(`${month}-01`), lte: dateOnly(`${month}-31`) } },
  });
}

export const regularizationService = {
  async list(me: MeContext) {
    const rows = await db.regularization.findMany({ where: { employeeId: me.employee.id }, orderBy: { workDate: 'desc' }, take: 100 });
    const map = await approvalChains(rows.map(r => r.approvalRequestId).filter((id): id is string => Boolean(id)));
    const month = istDate().slice(0, 7);
    return {
      data: rows.map(r => ({ id: r.id, date: isoDay(r.workDate), kind: r.kind, kindLabel: KIND_LABEL[r.kind], requestedIn: r.requestedIn, requestedOut: r.requestedOut, reason: r.reason, status: r.status, approval: r.approvalRequestId ? map.get(r.approvalRequestId) ?? [] : [] })),
      monthlyLimit: MONTHLY_LIMIT,
      usedThisMonth: await countInMonth(me.employee.id, month),
    };
  },

  async create(me: MeContext, input: { date: string; kind: RegularizationKind; requestedIn?: string; requestedOut?: string; reason: string }, request: Request) {
    const today = istDate();
    if (input.date > today) throw unprocessable('You can only regularize today or earlier.');
    if (input.date < addDays(today, -MAX_AGE_DAYS)) throw unprocessable(`Regularize within ${MAX_AGE_DAYS} days.`);
    if (input.kind === 'WRONG_TIME' && !input.requestedIn && !input.requestedOut) throw unprocessable('Give the correct clock-in or clock-out time.');
    if (input.requestedIn && input.requestedOut && input.requestedIn >= input.requestedOut) throw unprocessable('Clock-out must be after clock-in.');
    const duplicate = await db.regularization.findFirst({ where: { employeeId: me.employee.id, workDate: dateOnly(input.date), status: 'PENDING' } });
    if (duplicate) throw conflict('You already have a pending request for that day.');

    const created = await db.$transaction(async tx => {
      const reg = await tx.regularization.create({ data: { employeeId: me.employee.id, workDate: dateOnly(input.date), kind: input.kind, requestedIn: input.requestedIn ?? null, requestedOut: input.requestedOut ?? null, reason: input.reason.trim() } });
      const approval = await approvalService.create({ workflowKey: 'regularization', subjectType: 'regularization', subjectId: reg.id, requesterEmployeeId: me.employee.id, summary: `${me.name} · ${KIND_LABEL[input.kind]} · ${input.date}` }, tx);
      return tx.regularization.update({ where: { id: reg.id }, data: { approvalRequestId: approval.id } });
    });
    await audit({ auth: me, request, action: 'CREATED', entity: 'regularization', entityId: created.id, detail: { date: input.date, kind: input.kind } });
    const used = await countInMonth(me.employee.id, input.date.slice(0, 7));
    // Over the limit is allowed but flagged: HR sees repeat requests in the Attendance reports.
    return { id: created.id, status: created.status, usedThisMonth: used, monthlyLimit: MONTHLY_LIMIT, overLimit: used > MONTHLY_LIMIT, atLimit: used >= MONTHLY_LIMIT };
  },
};
