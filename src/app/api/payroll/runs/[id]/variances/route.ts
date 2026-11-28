import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/payroll/runs/{id}/variances: register lines with loss of pay, overtime, joiners, revisions or a change against last month. */
export const GET = route<IdParams>(async (_request, { params }) => {
  const reg = await payrollRunService.register(await requirePermission('payroll', 'view'), (await params).id);
  return json({ data: reg.data.filter(l => l.variances.length) });
});
