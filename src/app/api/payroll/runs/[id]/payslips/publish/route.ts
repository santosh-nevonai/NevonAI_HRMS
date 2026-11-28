import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/payroll/runs/{id}/payslips/publish: makes the run's payslips visible in Me and notifies employees. */
export const POST = route<IdParams>(async (request, { params }) => json(await payrollRunService.publish(await requirePermission('payroll', 'approve'), (await params).id, request)));
