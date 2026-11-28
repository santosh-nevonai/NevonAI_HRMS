import { requirePermission } from '@/server/auth/guard';
import { settlementBody } from '@/server/schemas/payroll';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/settlements: settlements plus people serving notice who don't have one yet. */
export const GET = route(async () => json(await settlementService.list(await requirePermission('payroll', 'view'))));

/** POST /api/settlements: create a draft for someone serving notice or exited. */
export const POST = route(async request => {
  const auth = await requirePermission('payroll', 'create');
  return json(await settlementService.create(auth, (await readJson(request, settlementBody)).employeeId, request), { status: 201 });
});
