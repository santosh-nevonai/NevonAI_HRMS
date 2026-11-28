import { requirePermission } from '@/server/auth/guard';
import { createRunBody } from '@/server/schemas/payroll';
import { payrollRunService } from '@/server/services/payroll/run.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/payroll/runs: latest 24 runs (totals masked without salary access). */
export const GET = route(async () => json({ data: await payrollRunService.list(await requirePermission('payroll', 'view')) }));

/** POST /api/payroll/runs: open the run for a month (one per month, in order). */
export const POST = route(async request => {
  const auth = await requirePermission('payroll', 'create');
  return json(await payrollRunService.create(auth, (await readJson(request, createRunBody)).period, request), { status: 201 });
});
