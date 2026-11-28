import { requireAuth } from '@/server/auth/guard';
import { audit } from '@/server/services/audit.service';
import { FILE_PURPOSES, fileService } from '@/server/services/file.service';
import type { FilePurpose } from '@/server/services/file.service';
import { badRequest, json, route } from '@/server/http';

/** POST /api/files — multipart upload: fields `file` and `purpose`. */
export const POST = route(async request => {
  const auth = await requireAuth();
  let form: FormData;
  try { form = await request.formData(); } catch { throw badRequest('Send the file as multipart/form-data.'); }
  const file = form.get('file');
  const purpose = String(form.get('purpose') ?? 'other');
  if (!(file instanceof File)) throw badRequest('Attach a file in the "file" field.');
  if (!FILE_PURPOSES.includes(purpose as FilePurpose)) throw badRequest(`purpose must be one of: ${FILE_PURPOSES.join(', ')}.`);
  const saved = await fileService.save(file, auth.userId, purpose as FilePurpose);
  await audit({ auth, request, action: 'UPLOADED', entity: 'file', entityId: saved.id, detail: { purpose, name: saved.originalName, size: saved.sizeBytes } });
  return json(saved, { status: 201 });
});
