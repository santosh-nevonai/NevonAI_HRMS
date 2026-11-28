import { z } from 'zod';
import { requirePermission } from '@/server/auth/guard';
import { accessRequestService } from '@/server/services/access-request.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const submitBody = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  employeeCode: z.string().trim().max(20).optional(),
  department: z.string().trim().max(120).optional(),
});

/** POST /api/auth/access-requests — public "request access" form. Always 202. */
export const POST = route(async request => {
  await accessRequestService.submit(await readJson(request, submitBody), request);
  return json({ message: 'Thanks. HR will review your request.' }, { status: 202 });
});

const listQuery = z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() });

/** GET /api/auth/access-requests — HR review queue. */
export const GET = route(async request => {
  await requirePermission('employees', 'create');
  const { status } = readQuery(request, listQuery);
  return json({ data: await accessRequestService.list(status) });
});
