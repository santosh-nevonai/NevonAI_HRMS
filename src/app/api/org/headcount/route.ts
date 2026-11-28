import { requirePermission } from '@/server/auth/guard';
import { orgService } from '@/server/services/workforce/org.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/org/headcount — by department, within scope. */
export const GET = route(async () => json({ data: await orgService.headcount(await requirePermission('employees', 'view')) }));
