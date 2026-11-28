import { requirePermission } from '@/server/auth/guard';
import { holidayBody, holidayQuery } from '@/server/schemas/company';
import { holidayService } from '@/server/services/company/holiday.service';
import { istDate } from '@/server/lib/dates';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/holidays?year&location: company-wide holidays plus each location's. */
export const GET = route(async request => {
  await requirePermission('company', 'view');
  const q = readQuery(request, holidayQuery);
  return json(await holidayService.list(q.year ?? Number(istDate().slice(0, 4)), q.location));
});

/** POST /api/holidays: organization-wide Time & leave editors only. */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await holidayService.save(auth, null, await readJson(request, holidayBody), request), { status: 201 });
});
