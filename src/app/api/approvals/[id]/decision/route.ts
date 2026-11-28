import { approvalService } from '@/server/services/approval.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';
import { decisionBody } from '@/server/schemas/time';
import { requireApprover } from '@/server/auth/approver';

/** POST /api/approvals/{id}/decision — approve, reject (remarks required) or partially approve (leave dates). */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requireApprover();
  const body = await readJson(request, decisionBody);
  const result = await approvalService.decide((await params).id, auth, body.decision, body.remarks, { dates: body.dates }, request);
  return json({ id: result.request.id, status: result.request.status, finished: result.finished });
});
