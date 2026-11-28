import { requirePermission } from '@/server/auth/guard';
import { z } from 'zod';
import { employeeService } from '@/server/services/workforce/employee.service';
import { readQuery, route } from '@/server/http';

const query = z.object({ search: z.string().trim().max(100).optional(), departmentId: z.uuid().optional(), status: z.enum(['ACTIVE', 'PROBATION', 'NOTICE_PERIOD', 'EXITED']).optional() });

/** GET /api/employees/export — CSV (opens in Excel), masked per role; audited. */
export const GET = route(async request => {
  const csv = await employeeService.exportCsv(await requirePermission('employees', 'view'), readQuery(request, query), request);
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="nevonai-employees.csv"', 'Cache-Control': 'private, no-store' } });
});
