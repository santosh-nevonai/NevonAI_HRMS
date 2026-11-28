import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { istDate } from '@/server/lib/dates';
import { rosterService } from '@/server/services/time/roster.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ week: isoDay.optional() });
const body = z.object({ cells: z.array(z.object({ employeeId: z.uuid(), date: isoDay, code: z.string().trim().toUpperCase().max(10) })).min(1).max(500) });

/** GET /api/roster?week=YYYY-MM-DD (any day in the week) */
export const GET = route(async request => {
  const auth = await requirePermission('time', 'view');
  return json(await rosterService.week(auth, readQuery(request, query).week ?? istDate()));
});

/** PUT /api/roster — set cells to a shift code or "OFF". */
export const PUT = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await rosterService.update(auth, (await readJson(request, body)).cells, request));
});
