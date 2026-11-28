import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { accessRequestService } from '@/server/services/access-request.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

const body = z.object({
  decision: z.enum(['approve', 'reject']),
  roleKey: z.string().max(40).optional(),
  employeeCode: z.string().max(20).optional(),
  note: z.string().max(500).optional(),
});

/** PATCH /api/auth/access-requests/{id} — approve (creates the user, issues an invite link) or reject. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'create');
  const { id } = await params;
  return json(await accessRequestService.review(id, auth, await readJson(request, body), request));
});
