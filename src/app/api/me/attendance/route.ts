import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { attendanceService } from '@/server/services/me/attendance.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const query = z.object({ from: day.optional(), to: day.optional() });

/** GET /api/me/attendance?from&to — log (default last 30 days), today's status and last week's hours. */
export const GET = route(async request => {
  const me = await requireEmployee();
  const { from, to } = readQuery(request, query);
  return json(await attendanceService.log(me, from, to));
});
