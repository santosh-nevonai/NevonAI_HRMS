import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { conflict, notFound, unprocessable } from '../../http';
import { addDays, dateOnly, eachDay, isoDay, weekStart } from '../../lib/dates';
import { audit } from '../audit.service';
import { notificationService } from '../notification.service';
import { fullName, timeScope } from './common';

export const OFF = 'OFF';

export const rosterService = {
  async shifts() {
    const [shifts, counts] = await Promise.all([
      db.shift.findMany({ orderBy: { code: 'asc' } }),
      db.rosterEntry.groupBy({ by: ['shiftId'], where: { date: { gte: dateOnly(weekStart(isoDay(new Date()))) } }, _count: { employeeId: true } }),
    ]);
    return shifts.map(s => ({ id: s.id, code: s.code, name: s.name, startTime: s.startTime, endTime: s.endTime, graceMinutes: s.graceMinutes, isActive: s.isActive, assignmentsFromThisWeek: counts.find(c => c.shiftId === s.id)?._count.employeeId ?? 0 }));
  },

  async saveShift(auth: AuthContext, id: string | null, input: { code: string; name: string; startTime: string; endTime: string; graceMinutes: number; isActive?: boolean }, request: Request) {
    if (input.startTime === input.endTime) throw unprocessable('Start and end times must differ.');
    if (id) {
      if (!(await db.shift.findUnique({ where: { id } }))) throw notFound('Shift');
    } else if (await db.shift.findUnique({ where: { code: input.code } })) {
      throw conflict(`Shift code ${input.code} is already used.`);
    }
    const s = id ? await db.shift.update({ where: { id }, data: input }) : await db.shift.create({ data: input });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'shift', entityId: s.code, detail: input });
    return { id: s.id };
  },

  /** A week (Monday start) for everyone in scope. Leave and holidays are worked out, not stored. */
  async week(auth: AuthContext, anyDayInWeek: string) {
    const from = weekStart(anyDayInWeek);
    const days = eachDay(from, addDays(from, 6));
    const people = await db.employee.findMany({ where: await timeScope(auth), orderBy: { firstName: 'asc' }, select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } } } });
    const ids = people.map(p => p.id);
    const [entries, leaves, holidays] = await Promise.all([
      db.rosterEntry.findMany({ where: { employeeId: { in: ids }, date: { gte: dateOnly(from), lte: dateOnly(days[6]) } }, include: { shift: { select: { code: true } } } }),
      db.leaveRequest.findMany({ where: { employeeId: { in: ids }, status: { in: ['APPROVED', 'PARTIALLY_APPROVED'] }, fromDate: { lte: dateOnly(days[6]) }, toDate: { gte: dateOnly(from) } } }),
      db.holiday.findMany({ where: { date: { gte: dateOnly(from), lte: dateOnly(days[6]) }, location: null } }),
    ]);
    const holidayOn = new Map(holidays.map(h => [isoDay(h.date), h.name]));
    const published = entries.length > 0 && entries.every(e => e.publishedAt);
    return {
      weekStart: from, days, published,
      rows: people.map(p => ({
        employee: { id: p.id, code: p.code, name: fullName(p), department: p.department.name },
        days: days.map(date => {
          const onLeave = leaves.some(l => l.employeeId === p.id && date >= isoDay(l.fromDate) && date <= isoDay(l.toDate) && (!Array.isArray(l.approvedDates) || (l.approvedDates as string[]).includes(date)));
          const entry = entries.find(e => e.employeeId === p.id && isoDay(e.date) === date);
          return { date, code: entry ? (entry.kind === 'WEEK_OFF' ? OFF : entry.shift?.code ?? null) : null, leave: onLeave, holiday: holidayOn.get(date) ?? null };
        }),
      })),
    };
  },

  /** Bulk set roster cells. `code` is a shift code or "OFF". Changing a cell un-publishes it. */
  async update(auth: AuthContext, cells: { employeeId: string; date: string; code: string }[], request: Request) {
    const allowed = new Set((await db.employee.findMany({ where: await timeScope(auth), select: { id: true } })).map(e => e.id));
    const shifts = new Map((await db.shift.findMany({ where: { isActive: true } })).map(s => [s.code, s.id]));
    for (const c of cells) {
      if (!allowed.has(c.employeeId)) throw notFound('Employee');
      if (c.code !== OFF && !shifts.has(c.code)) throw unprocessable(`Unknown shift "${c.code}".`);
    }
    await db.$transaction(cells.map(c => db.rosterEntry.upsert({
      where: { employeeId_date: { employeeId: c.employeeId, date: dateOnly(c.date) } },
      create: { employeeId: c.employeeId, date: dateOnly(c.date), kind: c.code === OFF ? 'WEEK_OFF' : 'SHIFT', shiftId: c.code === OFF ? null : shifts.get(c.code)! },
      update: { kind: c.code === OFF ? 'WEEK_OFF' : 'SHIFT', shiftId: c.code === OFF ? null : shifts.get(c.code)!, publishedAt: null },
    })));
    await audit({ auth, request, action: 'ROSTER_UPDATED', entity: 'roster', detail: { cells: cells.length } });
    return { updated: cells.length };
  },

  /** Marks a week as published and tells each affected employee. */
  async publish(auth: AuthContext, anyDayInWeek: string, request: Request) {
    const from = weekStart(anyDayInWeek);
    const to = addDays(from, 6);
    const scope = await timeScope(auth);
    const where = { employee: scope, date: { gte: dateOnly(from), lte: dateOnly(to) } };
    const people = [...new Set((await db.rosterEntry.findMany({ where, select: { employeeId: true } })).map(e => e.employeeId))];
    if (!people.length) throw unprocessable('There’s nothing rostered for that week yet.');
    const { count } = await db.rosterEntry.updateMany({ where, data: { publishedAt: new Date() } });
    for (const employeeId of people) await notificationService.toEmployee(employeeId, { kind: 'roster.published', title: `Your roster for the week of ${from} is published`, link: '/attendance' });
    await audit({ auth, request, action: 'ROSTER_PUBLISHED', entity: 'roster', entityId: from, detail: { entries: count, people: people.length } });
    return { weekStart: from, entries: count, people: people.length };
  },
};
