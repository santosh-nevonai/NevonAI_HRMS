import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { assetService } from '@/server/services/workforce/asset.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({ employeeId: z.uuid(), assignedOn: isoDay.optional() });

/** POST /api/assets/{id}/assign */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  const { employeeId, assignedOn } = await readJson(request, body);
  return json(await assetService.assign(auth, (await params).id, employeeId, assignedOn, request));
});
