import { requirePermission } from '@/server/auth/guard';
import { isoMonth } from '@/server/schemas/time';
import { filingService } from '@/server/services/payroll/filing.service';
import { badRequest, json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/statutory/filings[?period=YYYY-MM]: the due calendar. */
export const GET = route(async request => {
  await requirePermission('payroll', 'view');
  const period = new URL(request.url).searchParams.get('period');
  if (period && !isoMonth.safeParse(period).success) throw badRequest('Use YYYY-MM for the period.');
  return json({ data: await filingService.list(period ?? undefined) });
});
