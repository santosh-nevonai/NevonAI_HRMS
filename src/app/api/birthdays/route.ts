import { requirePermission } from '@/server/auth/guard';
import { birthdayQuery } from '@/server/schemas/company';
import { companyService } from '@/server/services/company/company.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/birthdays?upcoming=30: day and month only; people who opted out are left out. */
export const GET = route(async request => {
  await requirePermission('company', 'view');
  return json({ data: await companyService.birthdays(readQuery(request, birthdayQuery).upcoming) });
});
