import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { notFound, unprocessable } from '../../http';
import { dateOnly, eachDay, istDate, istInstant, istTime, isoDay, isWeekend } from '../../lib/dates';
import { audit } from '../audit.service';
import { isAutoClosed } from '../me/attendance.service';
import { MONTHLY_LIMIT } from '../me/regularization.service';
import { fullName, timeScope } from './common';

const MAX_IMPORT_ROWS = 5000;

function monthBounds(month: string) {
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

export const attendanceAdminService = {
  /** Everyone in scope for one day: present (and where), on leave, absent, weekend or holiday. */
  async day(auth: AuthContext, date: string, departmentId?: string) {
    const people = await db.employee.findMany({
      where: await timeScope(auth, departmentId ? { OR: [{ departmentId }, { department: { parentId: departmentId } }] } : {}),
      orderBy: { firstName: 'asc' }, select: { id: true, code: true, firstName: true, lastName: true, location: true, department: { select: { name: true } } },
    });
    const ids = people.map(p => p.id);
    const [records, leaves, holiday] = await Promise.all([
      db.attendanceRecord.findMany({ where: { employeeId: { in: ids }, workDate: dateOnly(date) }, orderBy: { clockInAt: 'asc' }, include: { geofence: { select: { name: true } } } }),
      db.leaveRequest.findMany({ where: { employeeId: { in: ids }, status: { in: ['APPROVED', 'PARTIALLY_APPROVED'] }, fromDate: { lte: dateOnly(date) }, toDate: { gte: dateOnly(date) } }, include: { leaveType: { select: { name: true } } } }),
      db.holiday.findFirst({ where: { date: dateOnly(date), location: null } }),
    ]);
    const now = Date.now();
    const today = istDate(new Date(now));
    const isPastDay = date < today;
    const rows = people.map(p => {
      const mine = records.filter(r => r.employeeId === p.id);
      const leave = leaves.find(l => l.employeeId === p.id && (!Array.isArray(l.approvedDates) || (l.approvedDates as string[]).includes(date)));
      const first = mine[0];
      const last = mine[mine.length - 1];
      const missedPunch = Boolean(last && ((!last.clockOutAt && isPastDay) || isAutoClosed(last.clockOutAt)));
      const minutes = mine.reduce((n, r) => {
        if ((!r.clockOutAt && isPastDay) || isAutoClosed(r.clockOutAt)) return n;
        return n + Math.max(0, Math.floor(((r.clockOutAt?.getTime() ?? now) - r.clockInAt.getTime()) / 60000));
      }, 0);
      const status = first ? (missedPunch ? 'MISSED_PUNCH' : last.clockOutAt ? 'PRESENT' : 'WORKING') : leave ? 'ON_LEAVE' : holiday ? 'HOLIDAY' : isWeekend(date) ? 'WEEKEND' : date > today ? 'UPCOMING' : 'ABSENT';
      return {
        employee: { id: p.id, code: p.code, name: fullName(p), department: p.department.name, location: p.location },
        status, clockIn: first ? istTime(first.clockInAt) : null, clockOut: !missedPunch && last?.clockOutAt ? istTime(last.clockOutAt) : null, minutes,
        source: first?.source ?? null, insideGeofence: first?.insideGeofence ?? null, place: first?.geofence?.name ?? null, distanceM: first?.distanceM ?? null,
        leave: leave ? leave.leaveType.name : null,
      };
    });
    const count = (s: string) => rows.filter(r => r.status === s).length;
    return { date, holiday: holiday?.name ?? null, summary: { total: rows.length, present: count('PRESENT') + count('WORKING') + count('MISSED_PUNCH'), onLeave: count('ON_LEAVE'), absent: count('ABSENT'), outsideGeofence: rows.filter(r => r.insideGeofence === false).length }, rows };
  },

  /** CSV punch import: employee_code,date,clock_in,clock_out (24-hour IST). Rows outside scope or duplicated are skipped. */
  async importCsv(auth: AuthContext, csv: string, request: Request) {
    const lines = csv.replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw unprocessable('The file is empty.');
    const header = lines[0].toLowerCase().replace(/\s/g, '');
    const body = header.startsWith('employee_code') ? lines.slice(1) : lines;
    if (body.length > MAX_IMPORT_ROWS) throw unprocessable(`Import up to ${MAX_IMPORT_ROWS} rows at a time.`);
    const inScope = new Map((await db.employee.findMany({ where: await timeScope(auth), select: { id: true, code: true } })).map(e => [e.code, e.id]));
    const errors: { line: number; message: string }[] = [];
    let imported = 0, skipped = 0;
    for (const [i, line] of body.entries()) {
      const lineNo = i + (body === lines ? 1 : 2);
      const [code, date, inT, outT] = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
      const employeeId = inScope.get(code?.toUpperCase());
      if (!employeeId) { errors.push({ line: lineNo, message: `Unknown or out-of-scope employee "${code}"` }); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date > istDate()) { errors.push({ line: lineNo, message: 'Date must be YYYY-MM-DD and not in the future' }); continue; }
      const time = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (!time.test(inT ?? '') || (outT && !time.test(outT))) { errors.push({ line: lineNo, message: 'Times must be HH:MM (24-hour)' }); continue; }
      if (outT && outT <= inT) { errors.push({ line: lineNo, message: 'Clock-out must be after clock-in' }); continue; }
      const clockInAt = istInstant(date, inT);
      if (await db.attendanceRecord.findFirst({ where: { employeeId, clockInAt }, select: { id: true } })) { skipped++; continue; }
      await db.attendanceRecord.create({ data: { employeeId, workDate: dateOnly(date), clockInAt, clockOutAt: outT ? istInstant(date, outT) : null, source: 'IMPORT' } });
      imported++;
    }
    await audit({ auth, request, action: 'IMPORTED', entity: 'attendance', detail: { imported, skipped, errors: errors.length } });
    return { imported, skippedDuplicates: skipped, errors: errors.slice(0, 100), errorCount: errors.length };
  },

  /** Month report per department: regularizations by outcome, repeat requesters, attendance rate. */
  async regularizationReport(auth: AuthContext, month: string) {
    const { from, to } = monthBounds(month);
    const people = await db.employee.findMany({ where: await timeScope(auth), select: { id: true, department: { select: { name: true, parent: { select: { name: true } } } } } });
    const deptOf = new Map(people.map(p => [p.id, p.department.parent?.name ?? p.department.name]));
    const ids = people.map(p => p.id);
    const [regs, records, holidays] = await Promise.all([
      db.regularization.findMany({ where: { employeeId: { in: ids }, workDate: { gte: dateOnly(from), lte: dateOnly(to) } }, select: { employeeId: true, status: true } }),
      db.attendanceRecord.findMany({ where: { employeeId: { in: ids }, workDate: { gte: dateOnly(from), lte: dateOnly(to) } }, select: { employeeId: true, workDate: true } }),
      db.holiday.findMany({ where: { date: { gte: dateOnly(from), lte: dateOnly(to) }, location: null }, select: { date: true } }),
    ]);
    const holidaySet = new Set(holidays.map(h => isoDay(h.date)));
    const today = istDate();
    const workingDays = eachDay(from, to < today ? to : today).filter(d => !isWeekend(d) && !holidaySet.has(d)).length;
    const departments = [...new Set(deptOf.values())].sort();
    return {
      month, workingDays,
      rows: departments.map(dept => {
        const members = people.filter(p => deptOf.get(p.id) === dept).map(p => p.id);
        const mine = regs.filter(r => members.includes(r.employeeId));
        const perPerson = new Map<string, number>();
        for (const r of mine) if (r.status !== 'CANCELLED') perPerson.set(r.employeeId, (perPerson.get(r.employeeId) ?? 0) + 1);
        const presentDays = new Set(records.filter(r => members.includes(r.employeeId)).map(r => `${r.employeeId}|${isoDay(r.workDate)}`)).size;
        return {
          department: dept, headcount: members.length, requests: mine.filter(r => r.status !== 'CANCELLED').length,
          approved: mine.filter(r => r.status === 'APPROVED' || r.status === 'PARTIALLY_APPROVED').length, rejected: mine.filter(r => r.status === 'REJECTED').length,
          pending: mine.filter(r => r.status === 'PENDING').length, repeatRequesters: [...perPerson.values()].filter(n => n >= MONTHLY_LIMIT).length,
          attendanceRate: workingDays && members.length ? Math.round((presentDays / (workingDays * members.length)) * 1000) / 10 : null,
        };
      }),
    };
  },

  /** People at or over the monthly regularization limit, and outside-geofence check-ins. */
  async alerts(auth: AuthContext, month: string) {
    const { from, to } = monthBounds(month);
    const scope = await timeScope(auth);
    const [regCounts, outside] = await Promise.all([
      db.regularization.groupBy({ by: ['employeeId'], where: { employee: scope, status: { not: 'CANCELLED' }, workDate: { gte: dateOnly(from), lte: dateOnly(to) } }, _count: { _all: true } }),
      db.attendanceRecord.groupBy({ by: ['employeeId'], where: { employee: scope, insideGeofence: false, workDate: { gte: dateOnly(from), lte: dateOnly(to) } }, _count: { _all: true } }),
    ]);
    const ids = [...new Set([...regCounts.map(r => r.employeeId), ...outside.map(o => o.employeeId)])];
    const names = new Map((await db.employee.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, firstName: true, lastName: true } })).map(e => [e.id, { code: e.code, name: fullName(e) }]));
    return {
      month, monthlyLimit: MONTHLY_LIMIT,
      regularizationLimit: regCounts.filter(r => r._count._all >= MONTHLY_LIMIT).map(r => ({ employee: { id: r.employeeId, ...names.get(r.employeeId)! }, count: r._count._all, over: r._count._all > MONTHLY_LIMIT })).sort((a, b) => b.count - a.count),
      outsideGeofence: outside.map(o => ({ employee: { id: o.employeeId, ...names.get(o.employeeId)! }, count: o._count._all })).sort((a, b) => b.count - a.count),
    };
  },

  geofences: () => db.geofence.findMany({ orderBy: { name: 'asc' } }).then(rows => rows.map(g => ({ id: g.id, name: g.name, latitude: Number(g.latitude), longitude: Number(g.longitude), radiusM: g.radiusM, isActive: g.isActive }))),

  async saveGeofence(auth: AuthContext, id: string | null, input: { name: string; latitude: number; longitude: number; radiusM: number; isActive?: boolean }, request: Request) {
    if (id && !(await db.geofence.findUnique({ where: { id } }))) throw notFound('Location');
    const g = id ? await db.geofence.update({ where: { id }, data: input }) : await db.geofence.create({ data: input });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'geofence', entityId: g.id, detail: input });
    return { id: g.id };
  },
};
