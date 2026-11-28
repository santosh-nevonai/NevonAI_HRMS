import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/payroll/runs/{id}/bank-file: bank transfer CSV after approval. Audited. */
export const GET = route<IdParams>(async (request, { params }) => {
  const { filename, body, missing } = await payrollRunService.bankFile(await requirePermission('payroll', 'approve'), (await params).id, request);
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store', 'X-Missing-Bank-Details': missing.join(',') } });
});
