import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { leaveAdminService } from '@/server/services/time/leave-admin.service';
import { json, readJson, route } from '@/server/http';

const body = z.object({
  employeeId: z.uuid(), leaveTypeCode: z.string().max(10), year: z.number().int().min(2000).max(2100),
  days: z.number().min(-60).max(60).multipleOf(0.5), note: z.string().trim().min(3).max(300),
});

/** POST /api/leave/balances/adjust — manual credit (+) or debit (−) with a reason; audited. */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await leaveAdminService.adjust(auth, await readJson(request, body), request), { status: 201 });
});
