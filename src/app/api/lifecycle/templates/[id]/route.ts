import { requirePermission } from '@/server/auth/guard';
import { templateBody } from '@/server/schemas/workforce';
import { lifecycleService } from '@/server/services/workforce/lifecycle.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/lifecycle/templates/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await lifecycleService.saveTemplate(auth, (await params).id, await readJson(request, templateBody), request));
});
