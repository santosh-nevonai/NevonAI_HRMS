import { requirePermission } from '@/server/auth/guard';
import { markFiledBody } from '@/server/schemas/payroll';
import { filingService } from '@/server/services/payroll/filing.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/statutory/filings/{id}/mark-filed: challan reference and date. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('payroll', 'approve');
  return json(await filingService.markFiled(auth, (await params).id, await readJson(request, markFiledBody), request));
});
