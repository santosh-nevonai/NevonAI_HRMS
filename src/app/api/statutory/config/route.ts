import { requirePermission } from '@/server/auth/guard';
import { rulesBody } from '@/server/schemas/payroll';
import { isoMonth } from '@/server/schemas/time';
import { payrollConfigService } from '@/server/services/payroll/config.service';
import { badRequest, json, readJson, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/statutory/config[?period=YYYY-MM]: the rules in force and the version history. */
export const GET = route(async request => {
  await requirePermission('payroll', 'view');
  const period = new URL(request.url).searchParams.get('period');
  if (period && !isoMonth.safeParse(period).success) throw badRequest('Use YYYY-MM for the period.');
  return json(await payrollConfigService.rules(period ?? undefined));
});

/** PUT /api/statutory/config: save a new version effective from the first of a month. */
export const PUT = route(async request => {
  const auth = await requirePermission('payroll', 'edit');
  return json(await payrollConfigService.saveRules(auth, await readJson(request, rulesBody), request));
});
