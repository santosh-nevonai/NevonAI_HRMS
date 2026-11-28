import { requirePermission } from '@/server/auth/guard';
import { designationBody } from '@/server/schemas/workforce';
import { orgService } from '@/server/services/workforce/org.service';
import { json, noContent, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/designations/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await orgService.saveDesignation(auth, (await params).id, await readJson(request, designationBody), request));
});

/** DELETE /api/designations/{id} — deactivates; refused while anyone holds it. */
export const DELETE = route<IdParams>(async (request, { params }) => {
  await orgService.deactivateDesignation(await requirePermission('employees', 'delete'), (await params).id, request);
  return noContent();
});
