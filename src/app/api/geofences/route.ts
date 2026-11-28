import { requirePermission } from '@/server/auth/guard';
import { attendanceAdminService } from '@/server/services/time/attendance-admin.service';
import { json, readJson, route } from '@/server/http';
import { geofenceBody } from '@/server/schemas/time';

export const dynamic = 'force-dynamic';

/** GET /api/geofences */
export const GET = route(async () => { await requirePermission('time', 'view'); return json({ data: await attendanceAdminService.geofences() }); });

/** POST /api/geofences */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  return json(await attendanceAdminService.saveGeofence(auth, null, await readJson(request, geofenceBody), request), { status: 201 });
});
