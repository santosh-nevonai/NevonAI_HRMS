import { requirePermission } from '@/server/auth/guard';
import { attendanceAdminService } from '@/server/services/time/attendance-admin.service';
import { badRequest, json, route } from '@/server/http';

const MAX_BYTES = 2 * 1024 * 1024;

/** POST /api/attendance/import — CSV (text/csv body, or multipart field "file"): employee_code,date,clock_in,clock_out. */
export const POST = route(async request => {
  const auth = await requirePermission('time', 'edit');
  let csv: string;
  if ((request.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) throw badRequest('Attach the CSV in the "file" field.');
    if (file.size > MAX_BYTES) throw badRequest('CSV files must be 2 MB or smaller.');
    csv = await file.text();
  } else {
    csv = await request.text();
    if (csv.length > MAX_BYTES) throw badRequest('CSV files must be 2 MB or smaller.');
  }
  return json(await attendanceAdminService.importCsv(auth, csv, request));
});
