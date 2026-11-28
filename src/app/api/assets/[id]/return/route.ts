import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { isoDay } from '@/server/schemas/time';
import { assetService } from '@/server/services/workforce/asset.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({ condition: z.string().trim().min(2).max(40), returnedOn: isoDay.optional() });

/** POST /api/assets/{id}/return — back to stock; feeds the exit clearance. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await assetService.recover(auth, (await params).id, await readJson(request, body), request));
});
