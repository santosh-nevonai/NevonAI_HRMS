import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { istDate } from '@/server/lib/dates';
import { attendanceAdminService } from '@/server/services/time/attendance-admin.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ date: isoDay.optional(), departmentId: z.uuid().optional() });

/** GET /api/attendance?date&departmentId — team attendance for a day, with geofence status. */
export const GET = route(async request => {
  const auth = await requirePermission('time', 'view');
  const { date, departmentId } = readQuery(request, query);
  return json(await attendanceAdminService.day(auth, date ?? istDate(), departmentId));
});
