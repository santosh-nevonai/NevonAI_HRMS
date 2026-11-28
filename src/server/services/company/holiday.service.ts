import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { scopeOf } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { companyService } from './company.service';

export type HolidayInput = { date: string; name: string; location?: string | null; optional?: boolean };

/** Holiday lists apply company-wide, so editing needs organization-wide Time access (not just the action). */
function requireOrgWideTime(auth: AuthContext) {
  if (scopeOf(auth, 'time') !== 'Organization') throw forbidden('Only roles with organization-wide Time & leave access can change the holiday list.');
}

const present = (h: { id: string; date: Date; name: string; location: string | null; optional: boolean }) =>
  ({ id: h.id, date: isoDay(h.date), name: h.name, location: h.location, optional: h.optional });

/** Leave requests (pending or approved) that span the date for people the holiday applies to: their day counts were worked out without it. */
async function overlappingLeave(date: string, location: string | null) {
  const day = dateOnly(date);
  return db.leaveRequest.count({
    where: { status: { in: ['PENDING', 'APPROVED', 'PARTIALLY_APPROVED'] }, fromDate: { lte: day }, toDate: { gte: day }, ...(location ? { employee: { location } } : {}) },
  });
}

export const holidayService = {
  async list(year: number, location?: string) {
    const rows = await db.holiday.findMany({
      where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }, ...(location ? { OR: [{ location: null }, { location }] } : {}) },
      orderBy: [{ date: 'asc' }, { location: 'asc' }],
    });
    return { year, data: rows.map(present), locations: await companyService.locations(), today: istDate() };
  },

  async save(auth: AuthContext, id: string | null, input: HolidayInput, request: Request) {
    requireOrgWideTime(auth);
    const today = istDate();
    const location = input.location?.trim() || null;
    if (location && !(await companyService.locations()).includes(location)) throw unprocessable('Choose one of the office locations, or leave it blank for all locations.');
    const existing = id ? await db.holiday.findUnique({ where: { id } }) : null;
    if (id && !existing) throw notFound('Holiday');
    // Past holidays have already been used in attendance, leave balances and pay.
    if (existing && isoDay(existing.date) < today) throw conflict('Past holidays can’t be changed; they’ve already been used in attendance, leave and pay.');
    if (input.date < today) throw unprocessable('Choose today or a later date.');
    const clash = await db.holiday.findFirst({ where: { date: dateOnly(input.date), location, NOT: id ? { id } : undefined } });
    if (clash) throw conflict(`${clash.name} is already on that date${location ? ` for ${location}` : ''}.`);
    const data = { date: dateOnly(input.date), name: input.name.trim(), location, optional: input.optional ?? false };
    const saved = id ? await db.holiday.update({ where: { id }, data }) : await db.holiday.create({ data });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'holiday', entityId: saved.id, detail: { date: input.date, name: data.name, location, optional: data.optional } });
    const affected = data.optional ? 0 : await overlappingLeave(input.date, location);
    return { ...present(saved), affectedLeaveRequests: affected };
  },

  async remove(auth: AuthContext, id: string, request: Request) {
    requireOrgWideTime(auth);
    const h = await db.holiday.findUnique({ where: { id } });
    if (!h) throw notFound('Holiday');
    if (isoDay(h.date) < istDate()) throw conflict('Past holidays can’t be removed; they’ve already been used in attendance, leave and pay.');
    const affected = h.optional ? 0 : await overlappingLeave(isoDay(h.date), h.location);
    await db.holiday.delete({ where: { id } });
    await audit({ auth, request, action: 'DELETED', entity: 'holiday', entityId: id, detail: { date: isoDay(h.date), name: h.name, location: h.location } });
    return { affectedLeaveRequests: affected };
  },

  /** Holidays that apply to someone at `location` (company-wide plus that location's). Optional holidays aren't days off by default. */
  where(location: string | null, extra: Prisma.HolidayWhereInput = {}): Prisma.HolidayWhereInput {
    return { AND: [extra, { optional: false }, { OR: [{ location: null }, ...(location ? [{ location }] : [])] }] };
  },
};
