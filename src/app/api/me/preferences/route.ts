import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { companyService } from '@/server/services/company/company.service';
import { json, readJson, route } from '@/server/http';

const body = z.object({ showBirthday: z.boolean() });

/** PATCH /api/me/preferences: currently whether colleagues see your birthday. */
export const PATCH = route(async request => {
  const me = await requireEmployee();
  return json(await companyService.setBirthdayVisibility(me, me.employee.id, (await readJson(request, body)).showBirthday, request));
});
