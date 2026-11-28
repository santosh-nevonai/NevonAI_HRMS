import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { rosterService } from '@/server/services/time/roster.service';
import { json, readJson, route } from '@/server/http';

const body = z.object({ week: isoDay });

/** POST /api/roster/publish — publishes the week and notifies the team. */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await rosterService.publish(auth, (await readJson(request, body)).week, request));
});
