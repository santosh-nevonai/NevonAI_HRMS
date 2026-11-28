import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { requirePermission } from '@/server/auth/guard';
import { requireEmployee } from '@/server/services/me/common';
import { overtimeService } from '@/server/services/time/overtime.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional() });
const body = z.object({ date: isoDay, hours: z.number().min(0.5).max(12).multipleOf(0.5), reason: z.string().trim().min(3).max(300) });

/** GET /api/overtime?status — team overtime (within the caller's scope) with totals. */
export const GET = route(async request => {
  const auth = await requirePermission('time', 'view');
  return json(await overtimeService.list(auth, readQuery(request, query).status));
});

/** POST /api/overtime — an employee logs their own overtime; routed to their manager. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await overtimeService.log(me, await readJson(request, body), request), { status: 201 });
});
