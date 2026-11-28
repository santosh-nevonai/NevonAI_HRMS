import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { reviewService } from '@/server/services/workforce/review.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).default('PENDING') });

/** GET /api/employee-documents?status — review queue across everyone in scope. */
export const GET = route(async request => json({ data: await reviewService.documents(await requirePermission('employees', 'view'), { status: readQuery(request, query).status }) }));
