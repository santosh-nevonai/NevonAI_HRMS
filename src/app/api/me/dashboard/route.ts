import { requireEmployee } from '@/server/services/me/common';
import { dashboardService } from '@/server/services/me/dashboard.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/dashboard — today's attendance, leave balances, last week's hours, birthdays, next holiday, approvals waiting. */
export const GET = route(async () => json(await dashboardService.get(await requireEmployee())));
