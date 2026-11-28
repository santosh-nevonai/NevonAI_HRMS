import { z } from 'zod';
import { approvalsInbox } from '@/server/services/time/approvals.service';
import { json, readQuery, route } from '@/server/http';
import { requireApprover } from '@/server/auth/approver';

export const dynamic = 'force-dynamic';

const query = z.object({ queue: z.enum(['pending', 'escalated', 'done']).default('pending'), kind: z.string().max(40).optional() });

/** GET /api/approvals?queue=pending|escalated|done&kind — requests routed to the caller, with the facts needed to decide. */
export const GET = route(async request => {
  const auth = await requireApprover();
  const { queue, kind } = readQuery(request, query);
  const [data, counts] = await Promise.all([approvalsInbox.list(auth, queue, kind), approvalsInbox.counts(auth)]);
  return json({ data, counts });
});
