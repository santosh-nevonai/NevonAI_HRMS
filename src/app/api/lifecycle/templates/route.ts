import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { templateBody } from '@/server/schemas/workforce';
import { lifecycleService } from '@/server/services/workforce/lifecycle.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ kind: z.enum(['ONBOARDING', 'OFFBOARDING']).optional() });

/** GET /api/lifecycle/templates */
export const GET = route(async request => { await requirePermission('employees', 'view'); return json({ data: await lifecycleService.templates(readQuery(request, query).kind) }); });

/** POST /api/lifecycle/templates */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'edit');
  return json(await lifecycleService.saveTemplate(auth, null, await readJson(request, templateBody), request), { status: 201 });
});
