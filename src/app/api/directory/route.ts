import { requirePermission } from '@/server/auth/guard';
import { directoryQuery } from '@/server/schemas/company';
import { companyService } from '@/server/services/company/company.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/directory?search&department&location&page: colleagues, non-sensitive fields only. */
export const GET = route(async request => {
  await requirePermission('company', 'view');
  return json(await companyService.directory(readQuery(request, directoryQuery)));
});
