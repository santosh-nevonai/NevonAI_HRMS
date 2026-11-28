import { requirePermission } from '@/server/auth/guard';
import { statusBody } from '@/server/schemas/workforce';
import { employeeService } from '@/server/services/workforce/employee.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/employees/{id}/status — status history. */
export const GET = route<IdParams>(async (_request, { params }) => json({ data: await employeeService.statusHistory(await requirePermission('employees', 'view'), (await params).id) }));

/** POST /api/employees/{id}/status — confirm probation, serve notice (starts offboarding), withdraw notice, or exit. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await employeeService.changeStatus(auth, (await params).id, await readJson(request, statusBody), request));
});
