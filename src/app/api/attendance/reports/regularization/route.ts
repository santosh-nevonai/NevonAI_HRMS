import { z } from 'zod';
import { isoMonth } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { istDate } from '@/server/lib/dates';
import { attendanceAdminService } from '@/server/services/time/attendance-admin.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ month: isoMonth.optional() });

/** GET /api/attendance/reports/regularization?month — per department, within the caller's scope. */
export const GET = route(async request => {
  const auth = await requirePermission('time', 'view');
  return json(await attendanceAdminService.regularizationReport(auth, readQuery(request, query).month ?? istDate().slice(0, 7)));
});
