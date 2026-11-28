import { requirePermission } from '@/server/auth/guard';
import { reviewService } from '@/server/services/workforce/review.service';
import { badRequest, json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/employees/{id}/documents */
export const GET = route<IdParams>(async (_request, { params }) => json({ data: await reviewService.documents(await requirePermission('employees', 'view'), { employeeId: (await params).id }) }));

/** POST /api/employees/{id}/documents — multipart: file, title, category. HR-issued, so it starts verified. */
export const POST = route<IdParams>(async (request, { params }) => {
  const auth = await requirePermission('employees', 'edit');
  let form: FormData;
  try { form = await request.formData(); } catch { throw badRequest('Send the document as multipart/form-data.'); }
  const file = form.get('file');
  if (!(file instanceof File)) throw badRequest('Attach a file in the "file" field.');
  return json(await reviewService.uploadForEmployee(auth, (await params).id, file, String(form.get('title') ?? '').slice(0, 160), String(form.get('category') ?? 'OTHER'), request), { status: 201 });
});
