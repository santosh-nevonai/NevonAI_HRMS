import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { checklistBody } from '@/server/schemas/workforce';
import { lifecycleService } from '@/server/services/workforce/lifecycle.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ kind: z.enum(['ONBOARDING', 'OFFBOARDING']).optional(), status: z.enum(['OPEN', 'COMPLETED', 'CANCELLED', 'ALL']).default('OPEN') });

/** GET /api/lifecycle?kind&status */
export const GET = route(async request => {
  const auth = await requirePermission('employees', 'view');
  const { kind, status } = readQuery(request, query);
  return json({ data: await lifecycleService.list(auth, kind, status) });
});

/** POST /api/lifecycle — start a checklist from a template (employee, or a named joiner). */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'create');
  return json(await lifecycleService.start(auth, await readJson(request, checklistBody), request), { status: 201 });
});
