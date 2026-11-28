import { requirePermission } from '@/server/auth/guard';
import { attendanceAdminService } from '@/server/services/time/attendance-admin.service';
import { json, readJson, route } from '@/server/http';
import type { IdParams } from '@/server/http';
import { geofenceBody } from '@/server/schemas/time';

/** PATCH /api/geofences/{id} */
export const PATCH = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('time', 'edit');
  return json(await attendanceAdminService.saveGeofence(auth, (await params).id, await readJson(request, geofenceBody), request));
});
