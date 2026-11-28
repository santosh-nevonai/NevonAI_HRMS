import { requirePermission } from '@/server/auth/guard';
import { holidayBody } from '@/server/schemas/company';
import { holidayService } from '@/server/services/company/holiday.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/holidays/{id}: future holidays only. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'edit');
  return json(await holidayService.save(auth, (await params).id, await readJson(request, holidayBody), request));
});

/** DELETE /api/holidays/{id}: future holidays only. */
export const DELETE = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'delete');
  return json(await holidayService.remove(auth, (await params).id, request));
});
