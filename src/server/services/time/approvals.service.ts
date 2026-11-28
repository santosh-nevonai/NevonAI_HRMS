import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { eachDay, isoDay, isWeekend } from '../../lib/dates';
import { approvalService } from '../approval.service';
import { fullName } from './common';

export type Queue = 'pending' | 'escalated' | 'done';
const num = (v: { toString(): string } | null | undefined) => (v == null ? null : Number(v.toString()));

/** Subject-specific facts an approver needs (dates, amounts, corrected times). */
async function subjectDetails(items: { subjectType: string; subjectId: string }[]) {
  const ids = (type: string) => items.filter(i => i.subjectType === type).map(i => i.subjectId);
  const [leaves, regs, claims, loans, overtime] = await Promise.all([
    db.leaveRequest.findMany({ where: { id: { in: ids('leave_request') } }, include: { leaveType: { select: { code: true, name: true } } } }),
    db.regularization.findMany({ where: { id: { in: ids('regularization') } } }),
    db.claim.findMany({ where: { id: { in: ids('claim') } } }),
    db.loan.findMany({ where: { id: { in: ids('loan') } } }),
    db.overtimeEntry.findMany({ where: { id: { in: ids('overtime') } } }),
  ]);
  const map = new Map<string, Record<string, unknown>>();
  for (const l of leaves) {
    const from = isoDay(l.fromDate), to = isoDay(l.toDate);
    map.set(l.id, { leaveType: l.leaveType, from, to, days: num(l.days), reason: l.reason, workingDates: eachDay(from, to).filter(d => !isWeekend(d)) });
  }
  for (const r of regs) map.set(r.id, { date: isoDay(r.workDate), kind: r.kind, requestedIn: r.requestedIn, requestedOut: r.requestedOut, reason: r.reason });
  for (const c of claims) map.set(c.id, { reference: c.reference, category: c.category, amount: num(c.amount), expenseDate: isoDay(c.expenseDate), note: c.note, receiptFileId: c.receiptFileId });
  for (const l of loans) map.set(l.id, { reference: l.reference, type: l.type, amount: num(l.amount), tenureMonths: l.tenureMonths, reason: l.reason });
  for (const o of overtime) map.set(o.id, { date: isoDay(o.workDate), hours: num(o.hours), reason: o.reason });
  return map;
}

export const approvalsInbox = {
  async list(auth: AuthContext, queue: Queue, kind?: string) {
    const steps = (await approvalService.queue(auth, queue)).filter(s => !kind || s.request.workflow.key === kind);
    const approverIds = [...new Set(steps.flatMap(s => s.request.steps.map(x => x.approverEmployeeId)).filter((id): id is string => Boolean(id)))];
    const approvers = new Map((await db.employee.findMany({ where: { id: { in: approverIds } }, select: { id: true, firstName: true, lastName: true } })).map(e => [e.id, fullName(e)]));
    const details = await subjectDetails(steps.map(s => s.request));
    const now = Date.now();
    // One row per request (an override role can see the same request through several steps).
    const seen = new Set<string>();
    return steps.filter(s => !seen.has(s.requestId) && seen.add(s.requestId)).map(s => {
      const r = s.request;
      const current = r.steps.find(x => x.status === 'PENDING');
      return {
        id: r.id, kind: r.workflow.key, kindLabel: r.workflow.name, subjectType: r.subjectType, subjectId: r.subjectId,
        summary: r.summary, status: r.status, submittedAt: r.createdAt.toISOString(),
        requester: { id: r.requester.id, code: r.requester.code, name: fullName(r.requester) },
        current: current ? {
          label: current.label, approver: current.approverEmployeeId ? approvers.get(current.approverEmployeeId) ?? null : current.approverRoleKey,
          dueAt: current.dueAt?.toISOString() ?? null, escalated: current.escalationCount > 0,
          hoursLeft: current.dueAt ? Math.round((current.dueAt.getTime() - now) / 3_600_000) : null,
        } : null,
        chain: r.steps.map(x => ({ label: x.label, status: x.status, approver: x.approverEmployeeId ? approvers.get(x.approverEmployeeId) ?? null : null, remarks: x.remarks, decidedAt: x.decidedAt?.toISOString() ?? null })),
        myDecision: queue === 'done' ? { status: s.status, remarks: s.remarks, decidedAt: s.decidedAt?.toISOString() ?? null } : null,
        detail: details.get(r.subjectId) ?? {},
      };
    });
  },

  /** Counts for the inbox tabs. */
  async counts(auth: AuthContext) {
    const [pending, escalated] = await Promise.all([approvalService.queue(auth, 'pending'), approvalService.queue(auth, 'escalated')]);
    return { pending: new Set(pending.map(s => s.requestId)).size, escalated: new Set(escalated.map(s => s.requestId)).size };
  },
};
