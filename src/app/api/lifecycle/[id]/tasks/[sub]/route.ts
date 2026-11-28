import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { lifecycleService } from '@/server/services/workforce/lifecycle.service';
import { json, readJson, route } from '@/server/http';

type Params = { params: Promise<{ id: string; sub: string }> };
const body = z.object({ done: z.boolean() });

/** PATCH /api/lifecycle/{id}/tasks/{taskId} — tick or untick a task; the checklist completes when all are done. */
export const PATCH = route<Params>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  const { id, sub } = await params;
  return json(await lifecycleService.setTask(auth, id, sub, (await readJson(request, body)).done, request));
});
