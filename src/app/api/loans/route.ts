import { requirePermission } from '@/server/auth/guard';
import { financeService } from '@/server/services/payroll/finance.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/loans: every loan and advance with repayment progress. Decisions go through /api/approvals/{id}/decision. */
export const GET = route(async () => json(await financeService.loans(await requirePermission('payroll', 'view'))));
