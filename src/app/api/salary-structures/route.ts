import { requirePermission } from '@/server/auth/guard';
import { structureBody } from '@/server/schemas/payroll';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/salary-structures[?includeInactive=true] */
export const GET = route(async request => {
  await requirePermission('payroll', 'view');
  return json({ data: await payrollConfigService.structures(new URL(request.url).searchParams.get('includeInactive') === 'true') });
});

/** POST /api/salary-structures */
export const POST = route(async request => {
  const auth = await requirePermission('payroll', 'edit');
  return json(await payrollConfigService.saveStructure(auth, null, await readJson(request, structureBody), request), { status: 201 });
});
