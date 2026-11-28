import { requirePermission } from '@/server/auth/guard';
import { departmentBody } from '@/server/schemas/workforce';
import { orgService } from '@/server/services/workforce/org.service';
import { json, noContent, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/departments/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await orgService.saveDepartment(auth, (await params).id, await readJson(request, departmentBody), request));
});

/** DELETE /api/departments/{id} — deactivates; refused while people, sub-departments or designations use it. */
export const DELETE = route<IdParams>(async (request, { params }) => {
  await orgService.deactivateDepartment(await requirePermission('employees', 'delete'), (await params).id, request);
  return noContent();
});
