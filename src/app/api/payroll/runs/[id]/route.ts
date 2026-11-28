import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/payroll/runs/{id}: status, step history and totals. */
export const GET = route<IdParams>(async (_request, { params }) => json(await payrollRunService.get(await requirePermission('payroll', 'view'), (await params).id)));
