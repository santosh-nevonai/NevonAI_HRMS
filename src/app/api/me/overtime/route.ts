import { requireEmployee } from '@/server/services/me/common';
import { overtimeService } from '@/server/services/time/overtime.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/overtime — the caller's own overtime entries. */
export const GET = route(async () => json({ data: await overtimeService.mine(await requireEmployee()) }));
