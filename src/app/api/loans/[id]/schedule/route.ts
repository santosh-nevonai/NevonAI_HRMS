import { requirePermission } from '@/server/auth/guard';
import { financeService } from '@/server/services/payroll/finance.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/loans/{id}/schedule: instalments recovered and still to come. */
export const GET = route<IdParams>(async (_request, { params }) => { await requirePermission('payroll', 'view'); return json(await financeService.loanSchedule((await params).id)); });
