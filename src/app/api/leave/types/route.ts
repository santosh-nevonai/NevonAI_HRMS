import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { leaveAdminService } from '@/server/services/time/leave-admin.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const body = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}$/, 'Use 2–6 letters'),
  name: z.string().trim().min(2).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #0ea5d3'),
  annualQuota: z.number().min(0).max(365),
  carryForward: z.boolean().default(false),
});

/** GET /api/leave/types */
export const GET = route(async () => { await requirePermission('time', 'view'); return json({ data: await leaveAdminService.types() }); });

/** POST /api/leave/types */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await leaveAdminService.createType(auth, await readJson(request, body), request), { status: 201 });
});
