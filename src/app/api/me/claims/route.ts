import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { CLAIM_CATEGORIES, payService } from '@/server/services/me/pay.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const body = z.object({
  category: z.enum(CLAIM_CATEGORIES),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  amount: z.number().positive().max(500_000),
  note: z.string().trim().min(3).max(300),
  receiptFileId: z.uuid().optional(),
});

/** GET /api/me/claims — own claims with approval progress. */
export const GET = route(async () => json({ data: await payService.claims(await requireEmployee()) }));

/** POST /api/me/claims — upload the receipt first via POST /api/files (purpose=claim-receipt). */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await payService.submitClaim(me, await readJson(request, body), request), { status: 201 });
});
