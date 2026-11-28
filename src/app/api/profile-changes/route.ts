import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { reviewService } from '@/server/services/workforce/review.service';
import { json, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING') });

/** GET /api/profile-changes?status — employees' self-service change requests, in scope. */
export const GET = route(async request => json({ data: await reviewService.profileChanges(await requirePermission('employees', 'edit'), readQuery(request, query).status) }));
