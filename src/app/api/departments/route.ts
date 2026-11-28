import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { departmentBody } from '@/server/schemas/workforce';
import { orgService } from '@/server/services/workforce/org.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ includeInactive: z.enum(['true', 'false']).optional() });

/** GET /api/departments — with sub-departments, head and headcount. */
export const GET = route(async request => { await requirePermission('employees', 'view'); return json({ data: await orgService.departments(readQuery(request, query).includeInactive === 'true') }); });

/** POST /api/departments — organization-wide roles only. */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'create');
  return json(await orgService.saveDepartment(auth, null, await readJson(request, departmentBody), request), { status: 201 });
});
