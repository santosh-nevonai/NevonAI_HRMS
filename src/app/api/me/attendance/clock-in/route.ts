import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { attendanceService } from '@/server/services/me/attendance.service';
import { badRequest, json, route } from '@/server/http';

const body = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).optional(),
}).partial();

/** POST /api/me/attendance/clock-in — optional geo reading; the server decides inside or outside the geofence. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  const text = await request.text();
  let raw: unknown = {};
  try { raw = text ? JSON.parse(text) : {}; } catch { throw badRequest('Request body must be valid JSON.'); }
  const parsed = body.safeParse(raw);
  if (!parsed.success) throw badRequest('Some fields are invalid.', parsed.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })));
  const { latitude, longitude, accuracy } = parsed.data;
  const geo = latitude !== undefined && longitude !== undefined ? { latitude, longitude, accuracy } : undefined;
  return json(await attendanceService.clockIn(me, geo, request), { status: 201 });
});
