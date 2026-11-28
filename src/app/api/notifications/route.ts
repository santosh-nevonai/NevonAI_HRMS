import { z } from 'zod';
import { requireAuth } from '@/server/auth/guard';
import { notificationService } from '@/server/services/notification.service';
import { json, noContent, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ unread: z.enum(['true', 'false']).optional() });

/** GET /api/notifications — the user's in-app notifications and unread count. */
export const GET = route(async request => {
  const auth = await requireAuth();
  const { unread } = readQuery(request, query);
  return json(await notificationService.list(auth.userId, { unreadOnly: unread === 'true' }));
});

/** POST /api/notifications — marks all as read. */
export const POST = route(async () => {
  const auth = await requireAuth();
  await notificationService.markAllRead(auth.userId);
  return noContent();
});
