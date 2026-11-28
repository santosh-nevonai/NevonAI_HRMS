import { requireEmployee } from '@/server/services/me/common';
import { payService } from '@/server/services/me/pay.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/payslips — published payslips, newest first. */
export const GET = route(async () => json({ data: await payService.payslips(await requireEmployee()) }));
