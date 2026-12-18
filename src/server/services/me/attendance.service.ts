import 'server-only';
import { db } from '../../db/client';
import { conflict, unprocessable } from '../../http';
import { addDays, dateOnly, distanceMetres, eachDay, istDate, istInstant, isoDay, istTime, isWeekend, weekStart } from '../../lib/dates';
import { audit } from '../audit.service';
import type { MeContext } from './common';

/** An open session older than this (or from a prior IST day) is closed at day end and flagged for regularization. */
const STALE_OPEN_MS = 16 * 3_600_000;
/** GPS readings worse than this don't count toward being inside a geofence. */
const MAX_ACCURACY_CREDIT_M = 100;

export type GeoReading = { latitude: number; longitude: number; accuracy?: number };

/** End-of-day IST instant (23:59:59 IST) used as a deterministic marker for auto clock-out. */
export function dayEndAutoClockOut(workDate: Date, clockInAt: Date) {
  const end = new Date(istInstant(isoDay(workDate), '23:59').getTime() + 59_000);
  return end > clockInAt ? end : new Date(clockInAt.getTime() + 59_000);
}

/** True when a record was auto-closed at day end (23:59:59 IST) and needs regularization. */
export function isAutoClosed(clockOutAt: Date | null) {
  return Boolean(clockOutAt && istTime(clockOutAt) === '23:59' && clockOutAt.getUTCSeconds() === 59);
}

async function openSession(employeeId: string, now = new Date()) {
  const today = dateOnly(istDate(now));
  return db.attendanceRecord.findFirst({
    where: { employeeId, clockOutAt: null, workDate: today, clockInAt: { gt: new Date(now.getTime() - STALE_OPEN_MS) } },
    orderBy: { clockInAt: 'desc' },
  });
}

/** Nearest active office and whether the reading falls inside its radius (allowing for GPS accuracy). */
async function locate(geo: GeoReading | undefined) {
  if (!geo) return { geofenceId: null, distanceM: null, insideGeofence: null, place: null };
  const fences = await db.geofence.findMany({ where: { isActive: true } });
  let best: { id: string; name: string; distance: number; radius: number } | null = null;
  for (const f of fences) {
    const distance = distanceMetres(geo.latitude, geo.longitude, Number(f.latitude), Number(f.longitude));
    if (!best || distance < best.distance) best = { id: f.id, name: f.name, distance, radius: f.radiusM };
  }
  if (!best) return { geofenceId: null, distanceM: null, insideGeofence: null, place: null };
  const inside = best.distance <= best.radius + Math.min(geo.accuracy ?? 0, MAX_ACCURACY_CREDIT_M);
  return { geofenceId: best.id, distanceM: best.distance, insideGeofence: inside, place: inside ? best.name : `Outside geofence (${(best.distance / 1000).toFixed(1)} km from ${best.name})` };
}

export function present(r: { id: string; workDate: Date; clockInAt: Date; clockOutAt: Date | null; source: string; insideGeofence: boolean | null; distanceM: number | null; geofence?: { name: string } | null }, now = Date.now(), today = istDate(new Date(now))) {
  const autoClosed = isAutoClosed(r.clockOutAt);
  const staleOpen = !r.clockOutAt && (isoDay(r.workDate) < today || now - r.clockInAt.getTime() >= STALE_OPEN_MS);
  const missedPunch = autoClosed || staleOpen;
  const open = !r.clockOutAt && !staleOpen;
  const end = r.clockOutAt?.getTime() ?? now;
  const minutes = missedPunch ? 0 : Math.max(0, Math.floor((end - r.clockInAt.getTime()) / 60000));
  return {
    id: r.id, date: isoDay(r.workDate), clockIn: r.clockInAt.toISOString(), clockOut: missedPunch ? null : r.clockOutAt?.toISOString() ?? null,
    clockInLocal: istTime(r.clockInAt), clockOutLocal: missedPunch || !r.clockOutAt ? null : istTime(r.clockOutAt),
    minutes, open, missedPunch, source: r.source,
    insideGeofence: r.insideGeofence, place: r.geofence?.name ?? null, distanceM: r.distanceM,
  };
}

export function computeLastWeek(items: ReturnType<typeof present>[], today: string) {
  const from = addDays(weekStart(today), -7);
  const to = addDays(from, 6);
  const weekDays = eachDay(from, to).filter(d => !isWeekend(d));
  const days = weekDays.map(date => ({
    date,
    minutes: items.filter(r => r.date === date && !r.open && !r.missedPunch).reduce((n, r) => n + r.minutes, 0),
  }));
  const worked = days.filter(d => d.minutes > 0);
  const averageMinutes = worked.length ? Math.round(worked.reduce((n, d) => n + d.minutes, 0) / worked.length) : 0;
  return { from, to, days, averageMinutes };
}

export const attendanceService = {
  /** Auto-closes any unclosed sessions from past IST days (or older than STALE_OPEN_MS) at day end (23:59:59 IST). */
  async closeStaleSessions(employeeId?: string, now = new Date()) {
    const today = dateOnly(istDate(now));
    const cutoff = new Date(now.getTime() - STALE_OPEN_MS);
    const stale = await db.attendanceRecord.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        clockOutAt: null,
        OR: [{ workDate: { lt: today } }, { clockInAt: { lte: cutoff } }],
      },
      select: { id: true, workDate: true, clockInAt: true },
    });
    if (!stale.length) return { closed: 0 };
    await db.$transaction(
      stale.map(r => db.attendanceRecord.update({ where: { id: r.id }, data: { clockOutAt: dayEndAutoClockOut(r.workDate, r.clockInAt) } })),
    );
    return { closed: stale.length };
  },

  async clockIn(me: MeContext, geo: GeoReading | undefined, request: Request) {
    await this.closeStaleSessions(me.employee.id);
    if (await openSession(me.employee.id)) throw conflict('You’re already clocked in. Clock out first.');
    const where = await locate(geo);
    const now = new Date();
    const todayDate = dateOnly(istDate(now));
    if (where.insideGeofence === false) {
      const wfhApproved = await db.regularization.findFirst({
        where: { employeeId: me.employee.id, workDate: todayDate, kind: 'WORK_FROM_HOME', status: 'APPROVED' },
        select: { id: true },
      });
      if (!wfhApproved) {
        throw unprocessable(`Clock-in blocked: ${where.place}. Move inside the office geofence or submit a Work from home regularization.`);
      }
    }
    const record = await db.attendanceRecord.create({
      data: {
        employeeId: me.employee.id, workDate: todayDate, clockInAt: now, source: 'WEB',
        inLatitude: geo?.latitude ?? null, inLongitude: geo?.longitude ?? null, inAccuracyM: geo?.accuracy ? Math.round(geo.accuracy) : null,
        geofenceId: where.geofenceId, distanceM: where.distanceM, insideGeofence: where.insideGeofence,
      },
      include: { geofence: { select: { name: true } } },
    });
    await audit({ auth: me, request, action: 'CLOCK_IN', entity: 'attendance', entityId: record.id, detail: { insideGeofence: where.insideGeofence, distanceM: where.distanceM } });
    return { ...present(record), placeLabel: where.place ?? 'Location not shared' };
  },

  async clockOut(me: MeContext, request: Request) {
    const open = await openSession(me.employee.id);
    if (!open) throw unprocessable('You’re not clocked in. If you forgot to clock in, raise a regularization request.');
    const record = await db.attendanceRecord.update({ where: { id: open.id }, data: { clockOutAt: new Date() }, include: { geofence: { select: { name: true } } } });
    await audit({ auth: me, request, action: 'CLOCK_OUT', entity: 'attendance', entityId: record.id });
    return present(record);
  },

  /** Log for a date range plus today's status and last week's daily hours. */
  async log(me: MeContext, from?: string, to?: string) {
    await this.closeStaleSessions(me.employee.id);
    const today = istDate();
    const end = to ?? today;
    const start = from ?? addDays(end, -29);
    if (start > end) throw unprocessable('“from” must be on or before “to”.');
    if (eachDay(start, end).length > 92) throw unprocessable('Choose a range of 92 days or fewer.');
    const lastWeekStart = addDays(weekStart(today), -7);
    const lastWeekEnd = addDays(lastWeekStart, 6);
    const rangeStart = start < lastWeekStart ? start : lastWeekStart;
    const rangeEnd = end > lastWeekEnd ? end : lastWeekEnd;
    const records = await db.attendanceRecord.findMany({
      where: { employeeId: me.employee.id, workDate: { gte: dateOnly(rangeStart), lte: dateOnly(rangeEnd) } },
      orderBy: { clockInAt: 'desc' }, include: { geofence: { select: { name: true } } },
    });
    const items = records.map(r => present(r));
    const open = await openSession(me.employee.id);
    const latestToday = items.find(r => r.date === today);
    return {
      today: { date: today, clockedIn: Boolean(open), current: open ? present(open) : latestToday ?? null },
      lastWeek: computeLastWeek(items, today),
      records: items.filter(r => r.date >= start && r.date <= end),
      range: { from: start, to: end },
    };
  },
};

