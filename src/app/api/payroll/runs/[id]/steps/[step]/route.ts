import { requireAuth } from '@/server/auth/guard';
import { stepParam } from '@/server/schemas/payroll';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { badRequest, json, route } from '@/server/http';
import { can } from '@/server/auth/permissions';
import { forbidden } from '@/server/http';

type Params = { params: Promise<{ id: string; step: string }> };

/** POST /api/payroll/runs/{id}/steps/{lock|unlock|compute|review|approve|disburse}: payroll.edit; approve and disburse need payroll.approve. */
export const POST = route<Params>(async (request, { params }) => {
  const auth = await requireAuth();
  if (!can(auth, 'payroll', 'edit') && !can(auth, 'payroll', 'approve')) throw forbidden();
  const { id, step } = await params;
  const parsed = stepParam.safeParse(step);
  if (!parsed.success) throw badRequest('Unknown payroll step.');
  return json(await payrollRunService.step(auth, id, parsed.data, request));
});
