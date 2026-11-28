import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { notFound } from '../../http';
import { istDate, isoDay } from '../../lib/dates';
import { canActOn } from '../approval.service';
import { addMonths, num } from './common';

type Chain = { requestId: string; status: string; steps: { label: string; status: string; approver: string | null }[]; canDecide: boolean };

/** Approval chains for claims / loans, with whether the caller can decide the pending step now. */
async function chains(auth: AuthContext, ids: string[]) {
  const requests = await db.approvalRequest.findMany({
    where: { id: { in: ids } },
    select: { id: true, status: true, requesterEmployeeId: true, steps: { orderBy: { level: 'asc' }, select: { label: true, status: true, approverEmployeeId: true, approverRoleKey: true, approver: { select: { firstName: true, lastName: true } } } } },
  });
  const map = new Map<string, Chain>();
  for (const r of requests) {
    const pending = r.steps.find(s => s.status === 'PENDING');
    map.set(r.id, {
      requestId: r.id, status: r.status,
      steps: r.steps.map(s => ({ label: s.label, status: s.status, approver: s.approver ? `${s.approver.firstName} ${s.approver.lastName}` : null })),
      canDecide: r.status === 'PENDING' && Boolean(pending) && canActOn(auth, pending!) && auth.employee?.id !== r.requesterEmployeeId,
    });
  }
  return map;
}

const person = (e: { id: string; code: string; firstName: string; lastName: string }) => ({ id: e.id, code: e.code, name: `${e.firstName} ${e.lastName}` });
const employeeSelect = { select: { id: true, code: true, firstName: true, lastName: true } } as const;

export const financeService = {
  /** Finance view of claims. `queue` = still in approval or approved and waiting for payroll. */
  async claims(auth: AuthContext, stage: 'queue' | 'all') {
    const rows = await db.claim.findMany({
      where: stage === 'queue' ? { status: { in: ['PENDING', 'APPROVED'] } } : {},
      orderBy: { createdAt: 'desc' }, take: 300, include: { employee: employeeSelect, receipt: { select: { id: true, originalName: true } } },
    });
    const map = await chains(auth, rows.map(r => r.approvalRequestId).filter((x): x is string => Boolean(x)));
    const thisMonth = istDate().slice(0, 7);
    const all = await db.claim.findMany({ where: { OR: [{ status: { in: ['PENDING', 'APPROVED'] } }, { status: 'PAID', paidInPeriod: thisMonth }] }, select: { status: true, amount: true } });
    return {
      data: rows.map(c => ({
        id: c.id, reference: c.reference, employee: person(c.employee), category: c.category, expenseDate: isoDay(c.expenseDate), amount: num(c.amount), note: c.note,
        status: c.status, paidInPeriod: c.paidInPeriod, receipt: c.receipt, approval: c.approvalRequestId ? map.get(c.approvalRequestId) ?? null : null,
      })),
      totals: {
        inApproval: all.filter(c => c.status === 'PENDING').length,
        pendingAmount: all.filter(c => c.status === 'PENDING').reduce((n, c) => n + num(c.amount), 0),
        awaitingPayroll: all.filter(c => c.status === 'APPROVED').reduce((n, c) => n + num(c.amount), 0),
        paidThisMonth: all.filter(c => c.status === 'PAID').reduce((n, c) => n + num(c.amount), 0),
      },
    };
  },

  async loans(auth: AuthContext) {
    const rows = await db.loan.findMany({ orderBy: { createdAt: 'desc' }, take: 300, include: { employee: employeeSelect, instalments: { select: { amount: true } } } });
    const map = await chains(auth, rows.map(r => r.approvalRequestId).filter((x): x is string => Boolean(x)));
    const data = rows.map(l => {
      const emi = num(l.emi);
      // Instalments recovered before payroll ran on this system are counted from instalmentsPaid.
      const recorded = l.instalments.reduce((n, i) => n + num(i.amount), 0);
      const legacy = Math.max(0, l.instalmentsPaid - l.instalments.length) * emi;
      const repaid = Math.min(num(l.amount), Math.round((recorded + legacy) * 100) / 100);
      return {
        id: l.id, reference: l.reference, employee: person(l.employee), type: l.type, amount: num(l.amount), tenureMonths: l.tenureMonths, emi: emi || null,
        instalmentsPaid: l.instalmentsPaid, repaid, outstanding: l.status === 'ACTIVE' ? Math.round((num(l.amount) - repaid) * 100) / 100 : 0, status: l.status, reason: l.reason,
        requestedOn: isoDay(l.createdAt), approval: l.approvalRequestId ? map.get(l.approvalRequestId) ?? null : null,
      };
    });
    return {
      data,
      totals: { active: data.filter(l => l.status === 'ACTIVE').length, outstanding: data.reduce((n, l) => n + l.outstanding, 0), requests: data.filter(l => l.status === 'REQUESTED').length },
    };
  },

  /** Instalments recovered so far and the expected schedule for the rest. */
  async loanSchedule(id: string) {
    const l = await db.loan.findUnique({ where: { id }, include: { instalments: { orderBy: { period: 'asc' } }, employee: employeeSelect } });
    if (!l) throw notFound('Loan');
    const emi = num(l.emi);
    const paid = l.instalments.map(i => ({ period: i.period, amount: num(i.amount), status: 'RECOVERED' as const }));
    const legacy = Math.max(0, l.instalmentsPaid - l.instalments.length);
    let outstanding = num(l.amount) - paid.reduce((n, i) => n + i.amount, 0) - legacy * emi;
    const upcoming: { period: string; amount: number; status: 'SCHEDULED' }[] = [];
    if (l.status === 'ACTIVE' && emi > 0) {
      // The next deduction is in the first month without a disbursed run.
      const lastRun = await db.payrollRun.findFirst({ where: { status: 'DISBURSED' }, orderBy: { period: 'desc' }, select: { period: true } });
      const start = lastRun ? addMonths(lastRun.period, 1) : istDate().slice(0, 7);
      for (let i = 0; i < l.tenureMonths && outstanding > 0.5; i++) {
        const amt = Math.round(Math.min(emi, outstanding) * 100) / 100;
        upcoming.push({ period: addMonths(start, i), amount: amt, status: 'SCHEDULED' });
        outstanding -= amt;
      }
    }
    return { id: l.id, reference: l.reference, employee: person(l.employee), amount: num(l.amount), emi, earlierInstalments: legacy, instalments: [...paid, ...upcoming] };
  },
};
