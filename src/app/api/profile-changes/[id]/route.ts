import { requirePermission } from '@/server/auth/guard';
import { reviewBody } from '@/server/schemas/workforce';
import { reviewService } from '@/server/services/workforce/review.service';
import { noContent, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/profile-changes/{id} — approve (applies the change) or reject with a note. */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  const { decision, note } = await readJson(request, reviewBody);
  await reviewService.reviewProfileChange(auth, (await params).id, decision, note, request);
  return noContent();
});
