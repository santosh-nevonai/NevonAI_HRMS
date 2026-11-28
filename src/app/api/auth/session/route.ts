import { db } from '@/server/db/client';
import { requireAuth } from '@/server/auth/guard';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/auth/session — who is signed in, their role, permission matrix and field access. */
export const GET = route(async () => {
  const auth = await requireAuth();
  const employee = auth.employee ? await db.employee.findUnique({
    where: { id: auth.employee.id },
    select: { id: true, code: true, firstName: true, lastName: true, workEmail: true, designation: { select: { title: true } }, department: { select: { name: true } } },
  }) : null;
  return json({
    user: { id: auth.userId, email: auth.email, name: auth.name },
    role: auth.role,
    employee: employee && { id: employee.id, code: employee.code, name: `${employee.firstName} ${employee.lastName}`, workEmail: employee.workEmail, designation: employee.designation.title, department: employee.department.name },
    permissions: auth.permissions,
    fieldAccess: auth.fields,
  }, { headers: { 'Cache-Control': 'no-store' } });
});
