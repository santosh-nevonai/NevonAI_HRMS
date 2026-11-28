import { requireEmployee } from '@/server/services/me/common';
import { leaveService } from '@/server/services/me/leave.service';
import { noContent, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** POST /api/me/leave/requests/{id}/cancel — pending requests, or approved leave that hasn't started. */
export const POST = route<IdParams>(async (request, { params }) => {
  const me = await requireEmployee('edit');
  await leaveService.cancel(me, (await params).id, request);
  return noContent();
});
