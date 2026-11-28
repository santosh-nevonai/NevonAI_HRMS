import { requirePermission } from '@/server/auth/guard';
import { lifecycleService } from '@/server/services/workforce/lifecycle.service';
import { noContent, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/lifecycle/{id}/cancel */
export const POST = route<IdParams>(async (request, { params }) => {
  await lifecycleService.cancel(await requirePermission('employees', 'edit'), (await params).id, request);
  return noContent();
});
