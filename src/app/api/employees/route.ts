import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { employeeCreateBody } from '@/server/schemas/workforce';
import { employeeService } from '@/server/services/workforce/employee.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({
  search: z.string().trim().max(100).optional(), departmentId: z.uuid().optional(), status: z.enum(['ACTIVE', 'PROBATION', 'NOTICE_PERIOD', 'EXITED']).optional(),
  page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

/** GET /api/employees — scoped and masked. */
export const GET = route(async request => json(await employeeService.list(await requirePermission('employees', 'view'), readQuery(request, query))));

/** POST /api/employees — needs department, designation and manager; optionally a login (with an admin-set password) and onboarding checklist. */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'create');
  return json(await employeeService.create(auth, await readJson(request, employeeCreateBody), request), { status: 201 });
});
