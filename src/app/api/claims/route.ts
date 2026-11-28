import { requirePermission } from '@/server/auth/guard';
import { claimsQuery } from '@/server/schemas/payroll';
import { financeService } from '@/server/services/payroll/finance.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/claims?stage=queue|all: finance view. Decisions go through /api/approvals/{id}/decision. */
export const GET = route(async request => {
  const auth = await requirePermission('payroll', 'view');
  return json(await financeService.claims(auth, readQuery(request, claimsQuery).stage));
});
