import { requirePermission } from '@/server/auth/guard';
import { orgService } from '@/server/services/workforce/org.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/org/tree — reporting lines within scope (flat list with managerId). */
export const GET = route(async () => json({ data: await orgService.tree(await requirePermission('employees', 'view')) }));
