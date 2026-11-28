import { requirePermission } from '@/server/auth/guard';
import { assetBody } from '@/server/schemas/workforce';
import { assetService } from '@/server/services/workforce/asset.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/assets/{id} — assignment history. */
export const GET = route<IdParams>(async (_request, { params }) => json({ data: await assetService.history(await requirePermission('employees', 'view'), (await params).id) }));

/** PATCH /api/assets/{id} — details, or retire / un-retire. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await assetService.save(auth, (await params).id, await readJson(request, assetBody), request));
});
