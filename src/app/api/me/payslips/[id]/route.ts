import { requireEmployee } from '@/server/services/me/common';
import { payService } from '@/server/services/me/pay.service';
import { json, route } from '@/server/http';
import type { IdParams } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/payslips/{id} — earnings and deductions. */
export const GET = route<IdParams>(async (_request, { params }) => json(await payService.payslip(await requireEmployee(), (await params).id)));
