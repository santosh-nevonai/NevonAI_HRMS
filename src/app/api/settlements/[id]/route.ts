import { requirePermission } from '@/server/auth/guard';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/settlements/{id}: payable, recoveries, net and clearances. */
export const GET = route<IdParams>(async (_request, { params }) => json(await settlementService.get(await requirePermission('payroll', 'view'), (await params).id)));
