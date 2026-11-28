import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/payroll/runs/{id}/register[?format=csv]: per-employee gross, deductions, net and variances. */
export const GET = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('payroll', 'view');
  const { id } = await params;
  if (new URL(request.url).searchParams.get('format') === 'csv') {
    const { filename, body } = await payrollRunService.registerCsv(auth, id, request);
    return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' } });
  }
  return json(await payrollRunService.register(auth, id));
});
