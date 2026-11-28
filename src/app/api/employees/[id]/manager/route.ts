import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { orgService } from '@/server/services/workforce/org.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({ managerId: z.uuid() });

/** PATCH /api/employees/{id}/manager — reassigns the reporting line (no loops); pending approvals move with it. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  return json(await orgService.reassignManager(auth, (await params).id, (await readJson(request, body)).managerId, request));
});
