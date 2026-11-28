/* Seed data for Time & leave: shifts, roster, overtime, approved team leave and live pending approvals. Idempotent. */
import { roster as sampleRoster, shifts as sampleShifts } from '../src/constants/hrms-data';
import { buildChain, parseLevels } from '../src/server/services/approval-chain';
import type { PrismaClient } from '../src/server/db/generated/client';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const HOUR = 3_600_000;
const SHIFT_TIMES: Record<string, [string, string, number]> = { G: ['09:00', '18:00', 15], M: ['06:00', '15:00', 10], N: ['22:00', '07:00', 10] };

type Ctx = { db: PrismaClient; ids: Map<string, string> };

/** Creates an approval request routed exactly like a live one, with the first `approved` levels already approved. */
async function seedApproval({ db, ids }: Ctx, a: { workflow: string; subjectType: string; subjectId: string; requester: string; summary: string; context?: { days?: number; amount?: number }; approved?: number; escalateTo?: string; submittedHoursAgo: number }) {
  if (await db.approvalRequest.findUnique({ where: { subjectType_subjectId: { subjectType: a.subjectType, subjectId: a.subjectId } } })) return null;
  const workflow = await db.approvalWorkflow.findUniqueOrThrow({ where: { key: a.workflow } });
  const requesterId = ids.get(a.requester)!;
  const emp = await db.employee.findUniqueOrThrow({ where: { id: requesterId }, select: { managerId: true, department: { select: { headId: true, parent: { select: { headId: true } } } } } });
  const plan = buildChain(parseLevels(workflow.levels), { id: requesterId, managerId: emp.managerId, departmentHeadId: emp.department.headId ?? emp.department.parent?.headId ?? null }, a.context);
  const approved = a.approved ?? 0;
  const submitted = new Date(Date.now() - a.submittedHoursAgo * HOUR);
  const userFor = async (employeeId: string | null) => (employeeId ? (await db.user.findUnique({ where: { employeeId }, select: { id: true } }))?.id ?? null : null);
  const steps = await Promise.all(plan.map(async (s, level) => {
    const isDone = level < approved, isCurrent = level === approved;
    const escalated = isCurrent && a.escalateTo;
    return {
      level, label: s.label, approverRoleKey: s.approverRoleKey,
      approverEmployeeId: escalated ? ids.get(a.escalateTo!)! : s.approverEmployeeId,
      escalatedFromEmployeeId: escalated ? s.approverEmployeeId : null, escalationCount: escalated ? 1 : 0,
      status: isDone ? 'APPROVED' as const : isCurrent ? 'PENDING' as const : 'WAITING' as const,
      dueAt: isCurrent ? new Date(Date.now() + (escalated ? workflow.slaHours : workflow.slaHours - a.submittedHoursAgo) * HOUR) : null,
      decidedAt: isDone ? new Date(submitted.getTime() + (level + 1) * HOUR) : null,
      decidedByUserId: isDone ? await userFor(s.approverEmployeeId) : null,
      remarks: isDone ? 'Approved' : null,
    };
  }));
  return db.approvalRequest.create({
    data: { workflowId: workflow.id, subjectType: a.subjectType, subjectId: a.subjectId, requesterEmployeeId: requesterId, summary: a.summary, currentLevel: approved, createdAt: submitted, steps: { create: steps } },
  });
}

export async function seedTime(db: PrismaClient, ids: Map<string, string>) {
  const ctx = { db, ids };
  const shiftIds = new Map<string, string>();
  for (const s of sampleShifts) {
    const [startTime, endTime, graceMinutes] = SHIFT_TIMES[s.code];
    const row = await db.shift.upsert({ where: { code: s.code }, create: { code: s.code, name: s.name, startTime, endTime, graceMinutes }, update: {} });
    shiftIds.set(s.code, row.id);
  }

  // Roster: this week (23–29 Nov, published) and next week (30 Nov – 6 Dec, draft) from the sample grid.
  const weeks = [{ start: '2026-11-23', published: true }, { start: '2026-11-30', published: false }];
  let rosterRows = 0;
  for (const w of weeks) {
    for (const r of sampleRoster) {
      for (let i = 0; i < 7; i++) {
        const date = new Date(d(w.start).getTime() + i * 86_400_000);
        const code = r.days[i] === 'L' ? 'G' : r.days[i]; // leave is derived from approved requests, not stored
        const employeeId = ids.get(r.id)!;
        const exists = await db.rosterEntry.findUnique({ where: { employeeId_date: { employeeId, date } } });
        if (exists) continue;
        await db.rosterEntry.create({ data: { employeeId, date, kind: code === 'O' ? 'WEEK_OFF' : 'SHIFT', shiftId: code === 'O' ? null : shiftIds.get(code)!, publishedAt: w.published ? d('2026-11-20') : null } });
        rosterRows++;
      }
    }
  }

  const leaveType = async (code: string) => (await db.leaveType.findUniqueOrThrow({ where: { code } })).id;
  /** Approved leave already in the past approval flow (shows on the team calendar and roster). */
  async function approvedLeave(code: string, type: string, from: string, to: string, days: number, reason: string) {
    const employeeId = ids.get(code)!;
    if (await db.leaveRequest.findFirst({ where: { employeeId, fromDate: d(from) } })) return;
    const leave = await db.leaveRequest.create({ data: { employeeId, leaveTypeId: await leaveType(type), fromDate: d(from), toDate: d(to), days, approvedDays: days, reason, status: 'APPROVED' } });
    await db.leaveLedgerEntry.create({ data: { employeeId, leaveTypeId: leave.leaveTypeId, year: Number(from.slice(0, 4)), days: -days, reason: 'LEAVE_TAKEN', leaveRequestId: leave.id } });
  }
  await approvedLeave('NV-015', 'CL', '2026-12-02', '2026-12-03', 2, 'Family function');
  await approvedLeave('NV-017', 'CL', '2026-12-03', '2026-12-03', 1, 'Personal work');
  await approvedLeave('NV-019', 'EL', '2026-12-28', '2026-12-31', 4, 'Year-end break');

  /** A pending leave request with its live approval. */
  async function pendingLeave(code: string, type: string, from: string, to: string, days: number, reason: string, opts: { escalateTo?: string; hoursAgo: number }) {
    const employeeId = ids.get(code)!;
    let leave = await db.leaveRequest.findFirst({ where: { employeeId, fromDate: d(from) } });
    if (!leave) leave = await db.leaveRequest.create({ data: { employeeId, leaveTypeId: await leaveType(type), fromDate: d(from), toDate: d(to), days, reason } });
    const name = (await db.employee.findUniqueOrThrow({ where: { id: employeeId } })).firstName;
    const typeName = (await db.leaveType.findUniqueOrThrow({ where: { code: type } })).name;
    const approval = await seedApproval(ctx, { workflow: 'leave', subjectType: 'leave_request', subjectId: leave.id, requester: code, summary: `${name} · ${typeName} · ${from}${to !== from ? ` to ${to}` : ''} (${days} day${days > 1 ? 's' : ''})`, context: { days }, escalateTo: opts.escalateTo, submittedHoursAgo: opts.hoursAgo });
    if (approval) await db.leaveRequest.update({ where: { id: leave.id }, data: { approvalRequestId: approval.id } });
  }
  await pendingLeave('NV-014', 'EL', '2026-12-22', '2026-12-24', 3, 'Family trip to Kochi', { hoursAgo: 6 });
  await pendingLeave('NV-021', 'SL', '2026-11-26', '2026-11-26', 1, 'Fever — doctor’s note attached', { escalateTo: 'NV-011', hoursAgo: 28 });

  // Vikram's missed punch, waiting for Samir.
  {
    const employeeId = ids.get('NV-017')!;
    let reg = await db.regularization.findFirst({ where: { employeeId, workDate: d('2026-11-18') } });
    if (!reg) reg = await db.regularization.create({ data: { employeeId, workDate: d('2026-11-18'), kind: 'MISSED_PUNCH', requestedIn: '06:05', requestedOut: '15:10', reason: 'Biometric was down at the Pune office' } });
    const approval = await seedApproval(ctx, { workflow: 'regularization', subjectType: 'regularization', subjectId: reg.id, requester: 'NV-017', summary: 'Vikram · Missed punch · 2026-11-18', submittedHoursAgo: 20 });
    if (approval) await db.regularization.update({ where: { id: reg.id }, data: { approvalRequestId: approval.id } });
  }

  // Pending claims: Arjun (manager), Aditya (manager approved → Finance), Farah (manager).
  const claims = [
    { reference: 'CLM-561', code: 'NV-014', category: 'LEARNING' as const, date: '2026-11-20', amount: 7999, note: 'Kubernetes course', approved: 0, hoursAgo: 30 },
    { reference: 'CLM-559', code: 'NV-023', category: 'TRAVEL' as const, date: '2026-11-18', amount: 18640, note: 'Client visit — Gurugram', approved: 1, hoursAgo: 50 },
    { reference: 'CLM-563', code: 'NV-024', category: 'MEALS' as const, date: '2026-11-21', amount: 2350, note: 'Team dinner with client', approved: 0, hoursAgo: 12 },
  ];
  for (const c of claims) {
    const claim = await db.claim.upsert({ where: { reference: c.reference }, create: { reference: c.reference, employeeId: ids.get(c.code)!, category: c.category, expenseDate: d(c.date), amount: c.amount, note: c.note }, update: {} });
    const name = (await db.employee.findUniqueOrThrow({ where: { id: claim.employeeId } })).firstName;
    const approval = await seedApproval(ctx, { workflow: 'expense', subjectType: 'claim', subjectId: claim.id, requester: c.code, summary: `${name} · ${c.category.toLowerCase()} claim ${c.reference} · ₹${c.amount.toLocaleString('en-IN')}`, context: { amount: c.amount }, approved: c.approved, submittedHoursAgo: c.hoursAgo });
    if (approval) await db.claim.update({ where: { id: claim.id }, data: { approvalRequestId: approval.id } });
  }

  // Priya's relocation advance, waiting for Samir.
  {
    const loan = await db.loan.upsert({ where: { reference: 'LN-034' }, create: { reference: 'LN-034', employeeId: ids.get('NV-021')!, type: 'RELOCATION_ADVANCE', amount: 50000, tenureMonths: 5, reason: 'Moving to Bengaluru' }, update: {} });
    const approval = await seedApproval(ctx, { workflow: 'loan', subjectType: 'loan', subjectId: loan.id, requester: 'NV-021', summary: 'Priya · relocation advance LN-034 · ₹50,000 over 5 months', context: { amount: 50000 }, submittedHoursAgo: 40 });
    if (approval) await db.loan.update({ where: { id: loan.id }, data: { approvalRequestId: approval.id } });
  }

  // Overtime: two approved, one paid, and Dev's pending entry waiting for Rahul.
  const overtime = [
    { code: 'NV-014', date: '2026-11-20', hours: 2, shift: 'G', reason: 'Release cut-over', status: 'APPROVED' as const, paid: null },
    { code: 'NV-017', date: '2026-11-19', hours: 1.5, shift: 'M', reason: 'Regression run for hotfix', status: 'APPROVED' as const, paid: null },
    { code: 'NV-019', date: '2026-11-15', hours: 4, shift: 'N', reason: 'Weekend patching window', status: 'APPROVED' as const, paid: '2026-10' },
    { code: 'NV-019', date: '2026-11-22', hours: 3.5, shift: 'N', reason: 'Production incident — DB failover', status: 'PENDING' as const, paid: null },
  ];
  for (const o of overtime) {
    const employeeId = ids.get(o.code)!;
    let entry = await db.overtimeEntry.findFirst({ where: { employeeId, workDate: d(o.date) } });
    if (!entry) entry = await db.overtimeEntry.create({ data: { employeeId, workDate: d(o.date), hours: o.hours, shiftId: shiftIds.get(o.shift)!, reason: o.reason, status: o.status, paidInPeriod: o.paid } });
    if (o.status === 'PENDING') {
      const approval = await seedApproval(ctx, { workflow: 'overtime', subjectType: 'overtime', subjectId: entry.id, requester: o.code, summary: `Dev · ${o.hours} h overtime on ${o.date}`, submittedHoursAgo: 10 });
      if (approval) await db.overtimeEntry.update({ where: { id: entry.id }, data: { approvalRequestId: approval.id } });
    }
  }

  const pending = await db.approvalRequest.count({ where: { status: 'PENDING' } });
  console.log(`✓ Time & leave: ${sampleShifts.length} shifts, ${rosterRows} new roster cells, approved team leave, overtime, ${pending} pending approvals`);
}
