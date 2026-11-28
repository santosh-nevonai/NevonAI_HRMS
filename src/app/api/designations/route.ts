import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { designationBody } from '@/server/schemas/workforce';
import { orgService } from '@/server/services/workforce/org.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ departmentId: z.uuid().optional() });

/** GET /api/designations — pay bands masked unless the role sees salary. */
export const GET = route(async request => {
  const auth = await requirePermission('employees', 'view');
  return json({ data: await orgService.designations(auth, readQuery(request, query).departmentId) });
});

/** POST /api/designations */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'create');
  return json(await orgService.saveDesignation(auth, null, await readJson(request, designationBody), request), { status: 201 });
});
