import { approvalService } from '@/server/services/approval.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';
import { requireApprover } from '@/server/auth/approver';
import { decisionBody } from '@/server/schemas/time';

/** POST /api/approvals/{id}/override — HR Admin / Super Admin, or the department head on an escalated request. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requireApprover();
  const body = await readJson(request, decisionBody);
  const result = await approvalService.decide((await params).id, auth, body.decision, body.remarks, { dates: body.dates, override: true }, request);
  return json({ id: result.request.id, status: result.request.status, finished: result.finished });
});
