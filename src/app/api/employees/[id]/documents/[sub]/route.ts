import { requirePermission } from '@/server/auth/guard';
import { documentReviewBody } from '@/server/schemas/workforce';
import { reviewService } from '@/server/services/workforce/review.service';
import { noContent, readJson, route } from '@/server/http';

type Params = { params: Promise<{ id: string; sub: string }> };

/** PATCH /api/employees/{id}/documents/{docId} — verify, or reject with a note. */
export const PATCH = route<Params>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  const { id, sub } = await params;
  const { decision, note } = await readJson(request, documentReviewBody);
  await reviewService.reviewDocument(auth, id, sub, decision, note, request);
  return noContent();
});
