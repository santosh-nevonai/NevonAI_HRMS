import { requirePermission } from '@/server/auth/guard';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/settlements/{id}/recalculate: refresh a draft from current records. */
export const POST = route<IdParams>(async (request, { params }) => json(await settlementService.recalculate(await requirePermission('payroll', 'edit'), (await params).id, request)));
