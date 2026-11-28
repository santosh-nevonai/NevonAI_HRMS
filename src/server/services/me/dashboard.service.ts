import 'server-only';
import { OVERRIDE_ROLES } from '../../auth/guard';
import { db } from '../../db/client';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { companyService } from '../company/company.service';
import { holidayService } from '../company/holiday.service';
import { attendanceService } from './attendance.service';
import type { MeContext } from './common';
import { leaveService } from './leave.service';

export const dashboardService = {
  async get(me: MeContext) {
    const today = istDate();
    const [attendance, balances, nextHoliday, birthdays, pendingApprovals] = await Promise.all([
      attendanceService.log(me, today, today),
      leaveService.balances(me),
      db.employee.findUnique({ where: { id: me.employee.id }, select: { location: true } })
        .then(e => db.holiday.findFirst({ where: holidayService.where(e?.location ?? null, { date: { gte: dateOnly(today) } }), orderBy: { date: 'asc' }, select: { date: true, name: true } })),
      companyService.birthdays(30, today),
      db.approvalStep.count({
        where: {
          status: 'PENDING', request: { status: 'PENDING' },
          ...(OVERRIDE_ROLES.has(me.role.key) ? {} : { OR: [{ approverEmployeeId: me.employee.id }, { approverRoleKey: me.role.key }] }),
        },
      }),
    ]);
    return {
      today,
      attendance: { clockedIn: attendance.today.clockedIn, current: attendance.today.current, lastWeek: attendance.lastWeek },
      leave: { balances, totalAvailable: balances.reduce((n, b) => n + b.available, 0) },
      nextHoliday: nextHoliday ? { date: isoDay(nextHoliday.date), name: nextHoliday.name } : null,
      birthdays,
      pendingApprovals,
    };
  },
};
