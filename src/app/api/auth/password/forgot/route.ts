import { z } from 'zod';
import { authService } from '@/server/services/auth.service';
import { json, readJson, route } from '@/server/http';

const body = z.object({ email: z.email().max(254) });

/** POST /api/auth/password/forgot — always 202, whether or not the account exists. */
export const POST = route(async request => {
  const { email } = await readJson(request, body);
  await authService.forgotPassword(email, request);
  return json({ message: 'If that email belongs to an account, a reset link is on its way.' }, { status: 202 });
});
