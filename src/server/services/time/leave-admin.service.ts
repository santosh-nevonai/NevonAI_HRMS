import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { dateOnly, eachDay, isoDay, isWeekend } from '../../lib/dates';
import { audit } from '../audit.service';
import { assertInScope, fullName, timeScope } from './common';

const num = (v: { toString(): string } | null | undefined) => (v == null ? 0 : Number(v.toString()));

export const leaveAdminService = {
  async types() {
    const rows = await db.leaveType.findMany({ orderBy: { code: 'asc' } });
    return rows.map(t => ({ id: t.id, code: t.code, name: t.name, color: t.color, annualQuota: num(t.annualQuota), carryForward: t.carryForward, isActive: t.isActive }));
  },

  async createType(auth: AuthContext, input: { code: string; name: string; color: string; annualQuota: number; carryForward: boolean }, request: Request) {
    if (await db.leaveType.findUnique({ where: { code: input.code } })) throw conflict(`Leave type ${input.code} already exists.`);
    const t = await db.leaveType.create({ data: input });
    await audit({ auth, request, action: 'CREATED', entity: 'leave_type', entityId: t.code, detail: input });
    return t;
  },

  async updateType(auth: AuthContext, id: string, input: Partial<{ name: string; color: string; annualQuota: number; carryForward: boolean; isActive: boolean }>, request: Request) {
    const existing = await db.leaveType.findUnique({ where: { id } });
    if (!existing) throw notFound('Leave type');
    const t = await db.leaveType.update({ where: { id }, data: input });
    await audit({ auth, request, action: 'UPDATED', entity: 'leave_type', entityId: t.code, detail: input });
    return t;
  },

  /** Manual credit or debit with a reason (e.g. comp-off earned, correction). Audited. */
  async adjust(auth: AuthContext, input: { employeeId: string; leaveTypeCode: string; year: number; days: number; note: string }, request: Request) {
    await assertInScope(auth, input.employeeId);
    const type = await db.leaveType.findUnique({ where: { code: input.leaveTypeCode } });
    if (!type) throw unprocessable('Unknown leave type.');
    if (input.days === 0) throw unprocessable('Adjust by a non-zero number of days.');
    if (input.days < 0) {
      const sum = await db.leaveLedgerEntry.aggregate({ where: { employeeId: input.employeeId, leaveTypeId: type.id, year: input.year }, _sum: { days: true } });
      if (num(sum._sum.days) + input.days < 0) throw unprocessable('That would take the balance below zero.');
    }
    const entry = await db.leaveLedgerEntry.create({ data: { employeeId: input.employeeId, leaveTypeId: type.id, year: input.year, days: input.days, reason: 'ADJUSTMENT', note: input.note.trim() } });
    await audit({ auth, request, action: 'BALANCE_ADJUSTED', entity: 'employee', entityId: input.employeeId, detail: { type: type.code, year: input.year, days: input.days, note: input.note } });
    return { id: entry.id };
  },

  /** Team leave for a month: who is off when, holidays, and working days with two or more people away. */
  async calendar(auth: AuthContext, month: string, departmentId?: string) {
    const from = `${month}-01`;
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    const to = `${month}-${String(last).padStart(2, '0')}`;
    const people = await db.employee.findMany({
      where: await timeScope(auth, departmentId ? { OR: [{ departmentId }, { department: { parentId: departmentId } }] } : {}),
      orderBy: [{ firstName: 'asc' }], select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } } },
    });
    const [leaves, holidays] = await Promise.all([
      db.leaveRequest.findMany({
        where: { employeeId: { in: people.map(p => p.id) }, status: { in: ['PENDING', 'APPROVED', 'PARTIALLY_APPROVED'] }, fromDate: { lte: dateOnly(to) }, toDate: { gte: dateOnly(from) } },
        include: { leaveType: { select: { code: true, name: true, color: true } } },
      }),
      db.holiday.findMany({ where: { date: { gte: dateOnly(from), lte: dateOnly(to) }, location: null }, select: { date: true, name: true } }),
    ]);
    const holidaySet = new Set(holidays.map(h => isoDay(h.date)));
    const days = eachDay(from, to);
    const away = new Map<string, Set<string>>(); // date → employees away
    const rows = people.map(p => {
      const mine = leaves.filter(l => l.employeeId === p.id).map(l => {
        const approvedDates = Array.isArray(l.approvedDates) ? (l.approvedDates as string[]) : null;
        const dates = (approvedDates ?? eachDay(isoDay(l.fromDate), isoDay(l.toDate))).filter(d => d >= from && d <= to && !isWeekend(d) && !holidaySet.has(d));
        for (const d of dates) { if (!away.has(d)) away.set(d, new Set()); away.get(d)!.add(p.id); }
        return { id: l.id, type: l.leaveType, status: l.status, from: isoDay(l.fromDate), to: isoDay(l.toDate), dates };
      });
      return { employee: { id: p.id, code: p.code, name: fullName(p), department: p.department.name }, leaves: mine };
    });
    return {
      month, days: days.map(d => ({ date: d, weekend: isWeekend(d), holiday: holidays.find(h => isoDay(h.date) === d)?.name ?? null })),
      rows, overlaps: days.filter(d => (away.get(d)?.size ?? 0) > 1).map(d => ({ date: d, count: away.get(d)!.size })),
    };
  },
};
