import { requireEmployee } from '@/server/services/me/common';
import { attendanceService } from '@/server/services/me/attendance.service';
import { json, route } from '@/server/http';

/** POST /api/me/attendance/clock-out */
export const POST = route(async request => json(await attendanceService.clockOut(await requireEmployee('create'), request)));
