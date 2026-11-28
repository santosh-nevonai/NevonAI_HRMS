import { requireAuth } from '@/server/auth/guard';
import { clearanceBody } from '@/server/schemas/payroll';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { json, readJson, route } from '@/server/http';

type Params = { params: Promise<{ id: string; key: string }> };

/** PATCH /api/settlements/{id}/clearances/{MANAGER|IT|FINANCE|HR}: each clearance belongs to its own team. */
export const PATCH = route<Params>(async (request, { params }) => {
  const auth = await requireAuth();
  const { id, key } = await params;
  return json(await settlementService.setClearance(auth, id, key.toUpperCase(), await readJson(request, clearanceBody), request));
});
