import { safeEqual } from '@/server/auth/tokens';
import { serverEnv } from '@/server/env';
import { approvalService } from '@/server/services/approval.service';
import { json, route, unauthorized } from '@/server/http';

/**
 * POST /api/jobs/escalations — moves overdue approval steps up the employee tree.
 * Call from a scheduler (e.g. every 15 minutes) with `Authorization: Bearer <JOB_SECRET>`.
 */
export const POST = route(async request => {
  const secret = serverEnv().JOB_SECRET;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || !safeEqual(given, secret)) throw unauthorized('Invalid job credentials.');
  return json(await approvalService.escalateOverdue());
});
