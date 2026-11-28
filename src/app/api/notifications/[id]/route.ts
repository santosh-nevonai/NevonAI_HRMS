import { requireAuth } from '@/server/auth/guard';
import { notificationService } from '@/server/services/notification.service';
import { noContent, route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** PATCH /api/notifications/{id} — marks one notification as read. */
export const PATCH = route<IdParams>(async (_request, { params }) => {
  const auth = await requireAuth();
  await notificationService.markRead(auth.userId, (await params).id);
  return noContent();
});
