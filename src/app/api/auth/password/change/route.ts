import { z } from 'zod';
import { requireAuth } from '@/server/auth/guard';
import { authService } from '@/server/services/auth.service';
import { noContent, readJson, route } from '@/server/http';

const body = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) });

/** POST /api/auth/password/change — signs out the user's other sessions. */
export const POST = route(async request => {
  const auth = await requireAuth();
  const { currentPassword, newPassword } = await readJson(request, body);
  await authService.changePassword(auth, currentPassword, newPassword, request);
  return noContent();
});
