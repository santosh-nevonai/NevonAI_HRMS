import { requirePermission } from '@/server/auth/guard';
import { orgService } from '@/server/services/workforce/org.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/org/routing-preview/{employeeId} — who a leave, regularization, overtime or expense request would go to. */
export const GET = route<IdParams>(async (_request, { params }) => json({ data: await orgService.routingPreview(await requirePermission('employees', 'view'), (await params).id) }));
