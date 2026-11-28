import { requirePermission } from '@/server/auth/guard';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, route } from '@/server/http';

type Params = { params: Promise<{ id: string; employeeId: string }> };

/** GET /api/payroll/runs/{id}/lines/{employeeId}: the payslip preview for one register line (salary access only). */
export const GET = route<Params>(async (_request, { params }) => {
  const { id, employeeId } = await params;
  return json(await payrollRunService.line(await requirePermission('payroll', 'view'), id, employeeId));
});
