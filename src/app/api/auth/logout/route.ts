import { authService } from '@/server/services/auth.service';
import { noContent, route } from '@/server/http';

/** POST /api/auth/logout — ends the session and clears the cookie. Safe to call when signed out. */
export const POST = route(async request => {
  await authService.logout(request);
  return noContent();
});
