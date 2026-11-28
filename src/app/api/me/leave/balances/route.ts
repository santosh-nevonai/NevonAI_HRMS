import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { leaveService } from '@/server/services/me/leave.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });

/** GET /api/me/leave/balances?year — credited, taken, pending and available days per leave type. */
export const GET = route(async request => {
  const me = await requireEmployee();
  const { year } = readQuery(request, query);
  return json({ data: await leaveService.balances(me, year) });
});
