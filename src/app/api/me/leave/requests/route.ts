import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { leaveService } from '@/server/services/me/leave.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const body = z.object({ leaveTypeCode: z.string().max(10), from: day, to: day, reason: z.string().trim().min(3).max(500) });
const query = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });

/** GET /api/me/leave/requests?year — own requests with approval progress. */
export const GET = route(async request => {
  const me = await requireEmployee();
  return json({ data: await leaveService.list(me, readQuery(request, query).year) });
});

/** POST /api/me/leave/requests — validates dates, overlap and balance; routes via the employee tree. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await leaveService.apply(me, await readJson(request, body), request), { status: 201 });
});
