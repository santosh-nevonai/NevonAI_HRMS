import 'server-only';
import { OVERRIDE_ROLES } from '../auth/guard';
import type { AuthContext } from '../auth/permissions';
import { db } from '../db/client';
import type { Prisma } from '../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../http';
import { employeeRepository } from '../repositories/employee.repository';
import { applyOutcome, validatePartialDates } from './approval-outcomes';
import { audit } from './audit.service';
import { buildChain, parseLevels } from './approval-chain';
import type { RequestContext } from './approval-chain';
import { notificationService } from './notification.service';

const HOUR = 3_600_000;
const stepInclude = { steps: { orderBy: { level: 'asc' as const } }, workflow: { select: { key: true, name: true, slaHours: true, escalate: true } } };

export type Decision = 'approve' | 'reject' | 'partial';

async function notifyStep(step: { approverEmployeeId: string | null; approverRoleKey: string | null }, title: string, link = '/approvals') {
  if (step.approverEmployeeId) await notificationService.toEmployee(step.approverEmployeeId, { kind: 'approval.pending', title, link });
  else if (step.approverRoleKey) await notificationService.toRole(step.approverRoleKey, { kind: 'approval.pending', title, link });
}

/** Whether this user may act on the step: the named approver, a holder of the step's role, or an override role. */
export function canActOn(auth: AuthContext, step: { approverEmployeeId: string | null; approverRoleKey: string | null }) {
  if (OVERRIDE_ROLES.has(auth.role.key)) return true;
  if (step.approverEmployeeId) return step.approverEmployeeId === auth.employee?.id;
  return step.approverRoleKey === auth.role.key;
}

export const approvalService = {
  /** Routes a new request through the employee tree. Called by module services (leave, regularization, claims…). */
  async create(input: { workflowKey: string; subjectType: string; subjectId: string; requesterEmployeeId: string; summary: string; context?: RequestContext }, tx: Prisma.TransactionClient = db) {
    const workflow = await tx.approvalWorkflow.findUnique({ where: { key: input.workflowKey } });
    if (!workflow) throw new Error(`Approval workflow "${input.workflowKey}" is not configured`);
    const requester = await employeeRepository.routingInfo(input.requesterEmployeeId);
    if (!requester) throw notFound('Requester');
    const plan = buildChain(parseLevels(workflow.levels), requester, input.context);
    const dueAt = new Date(Date.now() + workflow.slaHours * HOUR);
    const request = await tx.approvalRequest.create({
      data: {
        workflowId: workflow.id, subjectType: input.subjectType, subjectId: input.subjectId, requesterEmployeeId: input.requesterEmployeeId, summary: input.summary,
        steps: { create: plan.map((s, level) => ({ level, label: s.label, approverEmployeeId: s.approverEmployeeId, approverRoleKey: s.approverRoleKey, status: level === 0 ? 'PENDING' : 'WAITING', dueAt: level === 0 ? dueAt : null })) },
      },
      include: stepInclude,
    });
    await notifyStep(request.steps[0], `New ${workflow.name.toLowerCase()} request: ${input.summary}`);
    return request;
  },

  /**
   * Records a decision on the current step and advances, closes or rejects the request. When the request
   * finishes, the subject's outcome (leave deducted, attendance corrected, claim approved…) is applied in the
   * same transaction. `override` lets HR Admin / Super Admin, or the requester's department head on an
   * escalated step, act in place of the assigned approver.
   */
  async decide(requestId: string, auth: AuthContext, decision: Decision, remarks: string | undefined, options: { dates?: string[]; override?: boolean } = {}, request?: Request) {
    const current = await db.approvalRequest.findUnique({ where: { id: requestId }, include: { ...stepInclude, requester: { select: { department: { select: { headId: true, parent: { select: { headId: true } } } } } } } });
    if (!current) throw notFound('Approval request');
    if (current.status !== 'PENDING') throw conflict('This request has already been decided.');
    const step = current.steps.find(s => s.status === 'PENDING');
    if (!step) throw conflict('This request has no pending step.');
    const departmentHead = current.requester.department.headId ?? current.requester.department.parent?.headId ?? null;
    const overriding = options.override === true && !canActOn(auth, step);
    if (overriding) {
      const allowed = OVERRIDE_ROLES.has(auth.role.key) || (step.escalationCount > 0 && departmentHead !== null && departmentHead === auth.employee?.id);
      if (!allowed) throw forbidden('Only HR Admin, or the department head on an escalated request, can override.');
    } else if (!canActOn(auth, step)) {
      throw forbidden('This request is waiting for someone else.');
    }
    if (auth.employee?.id === current.requesterEmployeeId) throw forbidden('You can’t decide your own request.');
    if (decision === 'reject' && !remarks?.trim()) throw unprocessable('Remarks are required when rejecting.');
    const dates = decision === 'partial' ? await validatePartialDates(db, current.subjectType, current.subjectId, options.dates) : null;
    const detail: Prisma.InputJsonValue | undefined = dates ? { partial: true, dates } : overriding ? { override: true } : undefined;

    const isLast = step.level === current.steps.length - 1;
    const now = new Date();
    const result = await db.$transaction(async tx => {
      // Guard against two approvers deciding at once: only one update can flip PENDING.
      const claimed = await tx.approvalStep.updateMany({
        where: { id: step.id, status: 'PENDING' },
        data: { status: decision === 'reject' ? 'REJECTED' : 'APPROVED', decidedByUserId: auth.userId, decidedAt: now, remarks: remarks?.trim() || null, decisionDetail: detail },
      });
      if (!claimed.count) throw conflict('Someone else decided this request a moment ago.');
      if (decision === 'reject') {
        await tx.approvalStep.updateMany({ where: { requestId, status: 'WAITING' }, data: { status: 'SKIPPED' } });
        await applyOutcome(tx, current.subjectType, current.subjectId, 'REJECTED', null);
        return tx.approvalRequest.update({ where: { id: requestId }, data: { status: 'REJECTED', closedAt: now }, include: stepInclude });
      }
      if (isLast) {
        // Partial approvals narrow the dates; with several, only dates every partial approver accepted remain.
        const partials = [...current.steps.map(s => (s.decisionDetail as { partial?: boolean; dates?: string[] } | null)), detail as { partial?: boolean; dates?: string[] } | undefined]
          .filter((d): d is { partial: boolean; dates: string[] } => Boolean(d?.partial && d.dates));
        const approvedDates = partials.length ? partials.map(p => p.dates).reduce((a, b) => a.filter(x => b.includes(x))) : null;
        const status = approvedDates ? 'PARTIALLY_APPROVED' : 'APPROVED';
        await applyOutcome(tx, current.subjectType, current.subjectId, status, approvedDates);
        return tx.approvalRequest.update({ where: { id: requestId }, data: { status, closedAt: now }, include: stepInclude });
      }
      await tx.approvalStep.update({ where: { requestId_level: { requestId, level: step.level + 1 } }, data: { status: 'PENDING', dueAt: new Date(now.getTime() + current.workflow.slaHours * HOUR) } });
      return tx.approvalRequest.update({ where: { id: requestId }, data: { currentLevel: step.level + 1 }, include: stepInclude });
    });

    await audit({ auth, request, action: (overriding ? 'OVERRIDE_' : '') + (decision === 'reject' ? 'REJECTED' : decision === 'partial' ? 'PARTIALLY_APPROVED' : 'APPROVED'), entity: current.subjectType, entityId: current.subjectId, detail: { approvalRequestId: requestId, level: step.label, remarks: remarks ?? null, ...(dates ? { dates } : {}) } });
    if (result.status === 'PENDING') {
      await notifyStep(result.steps[step.level + 1], `${current.workflow.name} waiting for you: ${current.summary}`);
    } else {
      await notificationService.toEmployee(current.requesterEmployeeId, { kind: 'approval.decided', title: `${current.workflow.name} ${result.status === 'REJECTED' ? 'rejected' : result.status === 'PARTIALLY_APPROVED' ? 'partly approved' : 'approved'}: ${current.summary}`, body: remarks ?? '' });
    }
    return { request: result, finished: result.status !== 'PENDING' };
  },

  /**
   * SLA escalation (run by POST /api/jobs/escalations): an overdue step moves to the current approver's
   * own manager, the next node up the employee tree. Role-based steps re-notify the role instead.
   */
  async escalateOverdue(now = new Date()) {
    const overdue = await db.approvalStep.findMany({
      where: { status: 'PENDING', dueAt: { lt: now }, request: { status: 'PENDING', workflow: { escalate: true } } },
      include: { request: { include: { workflow: true } } },
      take: 500,
    });
    let escalated = 0;
    for (const step of overdue) {
      const nextDue = new Date(now.getTime() + step.request.workflow.slaHours * HOUR);
      const nextApprover = step.approverEmployeeId ? await employeeRepository.managerOf(step.approverEmployeeId) : null;
      if (nextApprover && nextApprover !== step.request.requesterEmployeeId) {
        await db.approvalStep.update({ where: { id: step.id }, data: { approverEmployeeId: nextApprover, escalatedFromEmployeeId: step.approverEmployeeId, escalationCount: { increment: 1 }, dueAt: nextDue } });
        await notifyStep({ approverEmployeeId: nextApprover, approverRoleKey: null }, `Escalated to you (SLA breached): ${step.request.summary}`);
        await notificationService.toEmployee(step.approverEmployeeId, { kind: 'approval.escalated', title: `Escalated to your manager: ${step.request.summary}` });
      } else {
        await db.approvalStep.update({ where: { id: step.id }, data: { escalationCount: { increment: 1 }, dueAt: nextDue } });
        await notifyStep(step, `Overdue (SLA breached): ${step.request.summary}`);
      }
      await audit({ action: 'ESCALATED', entity: step.request.subjectType, entityId: step.request.subjectId, detail: { approvalRequestId: step.requestId, level: step.label, to: nextApprover ?? step.approverRoleKey } });
      escalated++;
    }
    return { checked: overdue.length, escalated };
  },

  /** Withdraws a request (e.g. the employee cancels their leave). Open steps are skipped. */
  async cancel(requestId: string, tx: Prisma.TransactionClient = db) {
    await tx.approvalStep.updateMany({ where: { requestId, status: { in: ['WAITING', 'PENDING'] } }, data: { status: 'SKIPPED' } });
    await tx.approvalRequest.updateMany({ where: { id: requestId, status: 'PENDING' }, data: { status: 'CANCELLED', closedAt: new Date() } });
  },

  /** Approver inbox: pending (on time), escalated, or decided by this user. */
  async queue(auth: AuthContext, queue: 'pending' | 'escalated' | 'done') {
    const mine: Prisma.ApprovalStepWhereInput = OVERRIDE_ROLES.has(auth.role.key) ? {} : { OR: [{ approverEmployeeId: auth.employee?.id ?? '-' }, { approverRoleKey: auth.role.key }] };
    const where: Prisma.ApprovalStepWhereInput = queue === 'done'
      ? { decidedByUserId: auth.userId }
      : { ...mine, status: 'PENDING', request: { status: 'PENDING' }, escalationCount: queue === 'escalated' ? { gt: 0 } : 0 };
    return db.approvalStep.findMany({
      where, orderBy: queue === 'done' ? { decidedAt: 'desc' } : { dueAt: 'asc' }, take: 200,
      include: { request: { include: { ...stepInclude, requester: { select: { id: true, code: true, firstName: true, lastName: true } } } } },
    });
  },
};
