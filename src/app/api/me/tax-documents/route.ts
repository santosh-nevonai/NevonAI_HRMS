import { requireEmployee } from '@/server/services/me/common';
import { payService } from '@/server/services/me/pay.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/tax-documents — Form 16 and similar, published by payroll. Download via /api/files/{fileId}. */
export const GET = route(async () => json({ data: await payService.taxDocuments(await requireEmployee()) }));
