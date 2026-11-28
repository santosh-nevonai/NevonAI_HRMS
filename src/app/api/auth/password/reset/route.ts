import { z } from 'zod';
import { authService } from '@/server/services/auth.service';
import { noContent, readJson, route } from '@/server/http';

const body = z.object({ token: z.string().min(20).max(200), password: z.string().min(1).max(200) });

/** POST /api/auth/password/reset — sets a new password from a reset or invite link; signs out all sessions. */
export const POST = route(async request => {
  const { token, password } = await readJson(request, body);
  await authService.resetPassword(token, password, request);
  return noContent();
});
