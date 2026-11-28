import { requirePermission } from '@/server/auth/guard';
import { compensationBody } from '@/server/schemas/payroll';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/employees/{id}/compensation: revision history (viewing amounts is audited). */
export const GET = route<IdParams>(async (_request, { params }) => json({ data: await payrollConfigService.compensationHistory(await requirePermission('payroll', 'view'), (await params).id) }));

/** PUT /api/employees/{id}/compensation: record a revision from an effective date. */
export const PUT = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('payroll', 'edit');
  return json({ data: await payrollConfigService.reviseCompensation(auth, (await params).id, await readJson(request, compensationBody), request) });
});
