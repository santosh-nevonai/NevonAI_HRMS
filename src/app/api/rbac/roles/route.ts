import { requireAuth } from '@/server/auth/guard';
import { db } from '@/server/db/client';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/rbac/roles — roles with their permission matrix and field access (read-only until Phase 3). */
export const GET = route(async () => {
  await requireAuth();
  const roles = await db.role.findMany({ orderBy: { name: 'asc' }, include: { permissions: { orderBy: { module: 'asc' } }, fieldAccess: true } });
  return json({
    data: roles.map(r => ({
      key: r.key, name: r.name, description: r.description,
      permissions: Object.fromEntries(r.permissions.map(p => [p.module, { actions: p.actions, scope: p.scope }])),
      fieldAccess: Object.fromEntries(r.fieldAccess.map(f => [f.field, f.visible])),
    })),
  });
});
