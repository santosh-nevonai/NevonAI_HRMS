import { safeEqual } from '@/server/auth/tokens';
import { serverEnv } from '@/server/env';
import { json, route, unauthorized } from '@/server/http';
import { attendanceService } from '@/server/services/me/attendance.service';

/**
 * POST /api/jobs/auto-clockout — closes unclosed attendance sessions from prior IST days (or >16h old).
 * Call from a nightly scheduler with `Authorization: Bearer <JOB_SECRET>`.
 */
export const POST = route(async request => {
  const secret = serverEnv().JOB_SECRET;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || !safeEqual(given, secret)) throw unauthorized('Invalid job credentials.');
  return json(await attendanceService.closeStaleSessions());
});
