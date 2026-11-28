import { requireAuth } from '@/server/auth/guard';
import { fileService } from '@/server/services/file.service';
import { route } from '@/server/http';
import type { IdParams } from '@/server/http';

/** GET /api/files/{id} — streams the file to its owner or an authorised HR/payroll user; otherwise 404. */
export const GET = route<IdParams>(async (_request, { params }) => {
  const auth = await requireAuth();
  const { id } = await params;
  const { file, bytes } = await fileService.read(id, auth);
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});
