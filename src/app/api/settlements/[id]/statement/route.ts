import { requirePermission } from '@/server/auth/guard';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/settlements/{id}/statement: PDF statement (salary access only). Audited. */
export const GET = route<IdParams>(async (request, { params }) => {
  const { filename, bytes } = await settlementService.statement(await requirePermission('payroll', 'view'), (await params).id, request);
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
});
