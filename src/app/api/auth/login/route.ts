import { z } from 'zod';
import { authService } from '@/server/services/auth.service';
import { noContent, readJson, route } from '@/server/http';

const body = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

/** POST /api/auth/login — sets the HttpOnly session cookie on success. */
export const POST = route(async request => {
  const { email, password } = await readJson(request, body);
  await authService.login(email, password, request);
  return noContent();
});
