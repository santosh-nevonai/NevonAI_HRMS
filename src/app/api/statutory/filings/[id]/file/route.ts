import { requirePermission } from '@/server/auth/guard';
import { filingService } from '@/server/services/payroll/filing.service';
import { route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/statutory/filings/{id}/file: generated return file (PF ECR text, or CSV). Audited. */
export const GET = route<IdParams>(async (request, { params }) => {
  const { filename, body, contentType } = await filingService.file(await requirePermission('payroll', 'view'), (await params).id, request);
  return new Response(body, { headers: { 'Content-Type': contentType, 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' } });
});
