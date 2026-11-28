import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { LOAN_TYPES, payService } from '@/server/services/me/pay.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const body = z.object({
  type: z.enum(LOAN_TYPES),
  amount: z.number().positive(),
  tenureMonths: z.number().int().min(1).max(24),
  reason: z.string().trim().min(3).max(300),
});

/** GET /api/me/loans */
export const GET = route(async () => json({ data: await payService.loans(await requireEmployee()) }));

/** POST /api/me/loans — request an advance or loan (manager → HR Admin → Finance). */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await payService.requestLoan(me, await readJson(request, body), request), { status: 201 });
});
