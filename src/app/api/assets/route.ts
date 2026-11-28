import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { assetBody } from '@/server/schemas/workforce';
import { assetService } from '@/server/services/workforce/asset.service';
import { json, readJson, readQuery, route } from '@/server/http';

export const dynamic = 'force-dynamic';

const query = z.object({ type: z.string().trim().max(40).optional(), status: z.enum(['IN_STOCK', 'ALLOCATED', 'RETURN_DUE', 'RETIRED']).optional(), search: z.string().trim().max(60).optional() });

/** GET /api/assets — held by people in scope (stock: organization-wide roles). */
export const GET = route(async request => json(await assetService.list(await requirePermission('employees', 'view'), readQuery(request, query))));

/** POST /api/assets */
export const POST = route(async request => {
  const auth = await requirePermission('employees', 'create');
  return json(await assetService.save(auth, null, await readJson(request, assetBody), request), { status: 201 });
});
