import { requireEmployee } from '@/server/services/me/common';
import { profileService, UPLOAD_CATEGORIES } from '@/server/services/me/profile.service';
import { badRequest, json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/documents — own documents and their verification status. */
export const GET = route(async () => json({ data: await profileService.documents(await requireEmployee()) }));

/** POST /api/me/documents — multipart: file, title, category. Starts as Pending until HR verifies it. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  let form: FormData;
  try { form = await request.formData(); } catch { throw badRequest('Send the document as multipart/form-data.'); }
  const file = form.get('file');
  const category = String(form.get('category') ?? 'OTHER');
  const title = String(form.get('title') ?? '').slice(0, 160);
  if (!(file instanceof File)) throw badRequest('Attach a file in the "file" field.');
  if (!(UPLOAD_CATEGORIES as readonly string[]).includes(category)) throw badRequest(`category must be one of: ${UPLOAD_CATEGORIES.join(', ')}.`);
  return json(await profileService.uploadDocument(me, file, title, category as (typeof UPLOAD_CATEGORIES)[number], request), { status: 201 });
});
