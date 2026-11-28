import 'server-only';
import { db } from '../../db/client';
import { conflict, unprocessable } from '../../http';
import { addDays, dateOnly, distanceMetres, eachDay, istDate, isoDay, istTime, isWeekend, weekStart } from '../../lib/dates';
import { audit } from '../audit.service';
import type { MeContext } from './common';

/** An open session older than this is treated as a missed punch (to be regularized), not as "clocked in". */
const STALE_OPEN_MS = 16 * 3_600_000;
/** GPS readings worse than this don't count toward being inside a geofence. */
const MAX_ACCURACY_CREDIT_M = 100;

export type GeoReading = { latitude: number; longitude: number; accuracy?: number };

async function openSession(employeeId: string) {
  return db.attendanceRecord.findFirst({
    where: { employeeId, clockOutAt: null, clockInAt: { gt: new Date(Date.now() - STALE_OPEN_MS) } },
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

function present(r: { id: string; workDate: Date; clockInAt: Date; clockOutAt: Date | null; source: string; insideGeofence: boolean | null; distanceM: number | null; geofence?: { name: string } | null }, now = Date.now()) {
  const end = r.clockOutAt?.getTime() ?? now;
  return {
    id: r.id, date: isoDay(r.workDate), clockIn: r.clockInAt.toISOString(), clockOut: r.clockOutAt?.toISOString() ?? null,
    clockInLocal: istTime(r.clockInAt), clockOutLocal: r.clockOutAt ? istTime(r.clockOutAt) : null,
    minutes: Math.max(0, Math.floor((end - r.clockInAt.getTime()) / 60000)), open: !r.clockOutAt, source: r.source,
    insideGeofence: r.insideGeofence, place: r.geofence?.name ?? null, distanceM: r.distanceM,
  };
}

export const attendanceService = {
  async clockIn(me: MeContext, geo: GeoReading | undefined, request: Request) {
    if (await openSession(me.employee.id)) throw conflict('You’re already clocked in. Clock out first.');
    const where = await locate(geo);
    const now = new Date();
    const record = await db.attendanceRecord.create({
      data: {
        employeeId: me.employee.id, workDate: dateOnly(istDate(now)), clockInAt: now, source: 'WEB',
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
    const today = istDate();
    const end = to ?? today;
    const start = from ?? addDays(end, -29);
    if (start > end) throw unprocessable('“from” must be on or before “to”.');
    if (eachDay(start, end).length > 92) throw unprocessable('Choose a range of 92 days or fewer.');
    const lastWeekStart = addDays(weekStart(today), -7);
    const rangeStart = start < lastWeekStart ? start : lastWeekStart;
    const records = await db.attendanceRecord.findMany({
      where: { employeeId: me.employee.id, workDate: { gte: dateOnly(rangeStart), lte: dateOnly(end) } },
      orderBy: { clockInAt: 'desc' }, include: { geofence: { select: { name: true } } },
    });
    const items = records.map(r => present(r));
    const open = await openSession(me.employee.id);
    const latestToday = items.find(r => r.date === today);
    const weekDays = eachDay(lastWeekStart, addDays(lastWeekStart, 6)).filter(d => !isWeekend(d));
    const perDay = weekDays.map(date => ({ date, minutes: items.filter(r => r.date === date && !r.open).reduce((n, r) => n + r.minutes, 0) }));
    const worked = perDay.filter(d => d.minutes > 0);
    return {
      today: { date: today, clockedIn: Boolean(open), current: open ? present(open) : latestToday ?? null },
      lastWeek: { from: lastWeekStart, to: addDays(lastWeekStart, 6), days: perDay, averageMinutes: worked.length ? Math.round(worked.reduce((n, d) => n + d.minutes, 0) / worked.length) : 0 },
      records: items.filter(r => r.date >= start && r.date <= end),
      range: { from: start, to: end },
    };
  },
};

