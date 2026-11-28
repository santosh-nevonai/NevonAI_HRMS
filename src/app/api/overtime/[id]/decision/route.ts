import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { overtimeService } from '@/server/services/time/overtime.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({ decision: z.enum(['approve', 'reject']), remarks: z.string().trim().max(500).optional() });

/** POST /api/overtime/{id}/decision — shortcut to the entry's approval step. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'approve');
  const { decision, remarks } = await readJson(request, body);
  const result = await overtimeService.decide(auth, (await params).id, decision, remarks, request);
  return json({ status: result.request.status, finished: result.finished });
});
