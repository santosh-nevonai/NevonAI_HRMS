import { requirePermission } from '@/server/auth/guard';
import { employeePatchBody } from '@/server/schemas/workforce';
import { employeeService } from '@/server/services/workforce/employee.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/employees/{id or code} — viewing unmasked sensitive fields is audited. */
export const GET = route<IdParams>(async (request, { params }) => json(await employeeService.get(await requirePermission('employees', 'view'), (await params).id, request)));

/** PATCH /api/employees/{id} — sensitive fields only by roles that can see them. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await employeeService.update(auth, (await params).id, await readJson(request, employeePatchBody), request));
});
