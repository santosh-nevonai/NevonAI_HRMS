import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { regularizationService } from '@/server/services/me/regularization.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  kind: z.enum(['MISSED_PUNCH', 'WRONG_TIME', 'WORK_FROM_HOME']),
  requestedIn: time.optional(),
  requestedOut: time.optional(),
  reason: z.string().trim().min(3).max(500),
});

/** GET /api/me/regularizations — own requests plus this month's count against the limit. */
export const GET = route(async () => json(await regularizationService.list(await requireEmployee())));

/** POST /api/me/regularizations — routed to the reporting manager, then HR. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await regularizationService.create(me, await readJson(request, body), request), { status: 201 });
});
