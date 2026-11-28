import { z } from 'zod';
import { isoMonth } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { leaveAdminService } from '@/server/services/time/leave-admin.service';
import { istDate } from '@/server/lib/dates';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ month: isoMonth.optional(), departmentId: z.uuid().optional() });

/** GET /api/leave/calendar?month=YYYY-MM&departmentId — team leave with overlap days flagged. */
export const GET = route(async request => {
  const auth = await requirePermission('time', 'view');
  const { month, departmentId } = readQuery(request, query);
  return json(await leaveAdminService.calendar(auth, month ?? istDate().slice(0, 7), departmentId));
});
