import { requireAuth, requirePermission } from '@/server/auth/guard';
import { companyProfileBody } from '@/server/schemas/company';
import { companyService } from '@/server/services/company/company.service';
import { json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/company: the employer profile printed on payslips (any signed-in user). */
export const GET = route(async () => { await requireAuth(); return json(await companyService.profile()); });

/** PATCH /api/company: Admin settings. */
export const PATCH = route(async request => {
  const auth = await requirePermission('admin', 'edit');
  return json(await companyService.saveProfile(auth, await readJson(request, companyProfileBody), request));
});
