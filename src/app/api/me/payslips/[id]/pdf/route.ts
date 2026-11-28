import { requireEmployee } from '@/server/services/me/common';
import { payService } from '@/server/services/me/pay.service';
import { route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/me/payslips/{id}/pdf */
export const GET = route<IdParams>(async (request, { params }) => {
  const { filename, bytes } = await payService.payslipPdf(await requireEmployee(), (await params).id, request);
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
});
