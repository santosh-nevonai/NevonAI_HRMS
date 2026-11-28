import { requirePermission } from '@/server/auth/guard';
import { previewBody } from '@/server/schemas/payroll';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { json, readJson, route } from '@/server/http';

/** POST /api/salary-structures/preview: the CTC breakup calculator (writes nothing). */
export const POST = route(async request => {
  await requirePermission('payroll', 'view');
  return json(await payrollConfigService.preview(await readJson(request, previewBody)));
});
