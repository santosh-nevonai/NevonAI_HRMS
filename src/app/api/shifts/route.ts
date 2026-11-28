import { requirePermission } from '@/server/auth/guard';
import { rosterService } from '@/server/services/time/roster.service';
import { json, readJson, route } from '@/server/http';
import { shiftBody } from '@/server/schemas/time';

export const dynamic = 'force-dynamic';

/** GET /api/shifts */
export const GET = route(async () => { await requirePermission('time', 'view'); return json({ data: await rosterService.shifts() }); });

/** POST /api/shifts */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await rosterService.saveShift(auth, null, await readJson(request, shiftBody), request), { status: 201 });
});
