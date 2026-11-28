import { requirePermission } from '@/server/auth/guard';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/payroll/compensation: current structure and CTC for everyone (CTC masked without salary access). */
export const GET = route(async () => json({ data: await payrollConfigService.compensationList(await requirePermission('payroll', 'view')) }));
