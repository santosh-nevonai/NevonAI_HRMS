import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { leaveAdminService } from '@/server/services/time/leave-admin.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({
  name: z.string().trim().min(2).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), annualQuota: z.number().min(0).max(365),
  carryForward: z.boolean(), isActive: z.boolean(),
}).partial();

/** PATCH /api/leave/types/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'edit');
  return json(await leaveAdminService.updateType(auth, (await params).id, await readJson(request, body), request));
});
