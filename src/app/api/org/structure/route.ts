import { requirePermission } from '@/server/auth/guard';
import { orgService } from '@/server/services/workforce/org.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/org/structure — company → department → sub-department → post → employee. */
export const GET = route(async () => json(await orgService.structure(await requirePermission('employees', 'view'))));
