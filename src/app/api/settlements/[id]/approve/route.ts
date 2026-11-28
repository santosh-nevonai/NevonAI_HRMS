import { requirePermission } from '@/server/auth/guard';
import { settlementService } from '@/server/services/payroll/settlement.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/settlements/{id}/approve: only when every clearance is done. */
export const POST = route<IdParams>(async (request, { params }) => json(await settlementService.approve(await requirePermission('payroll', 'approve'), (await params).id, request)));
