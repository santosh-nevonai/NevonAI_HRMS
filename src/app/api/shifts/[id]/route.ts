import { requirePermission } from '@/server/auth/guard';
import { rosterService } from '@/server/services/time/roster.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';
import { shiftBody } from '@/server/schemas/time';

/** PATCH /api/shifts/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'edit');
  return json(await rosterService.saveShift(auth, (await params).id, await readJson(request, shiftBody), request));
});
