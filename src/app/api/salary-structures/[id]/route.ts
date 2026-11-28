import { requirePermission } from '@/server/auth/guard';
import { structureBody } from '@/server/schemas/payroll';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/salary-structures/{id}: refused if it would not work for someone already on it. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('payroll', 'edit');
  return json(await payrollConfigService.saveStructure(auth, (await params).id, await readJson(request, structureBody), request));
});
