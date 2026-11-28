import { requireEmployee } from '@/server/services/me/common';
import { profileService } from '@/server/services/me/profile.service';
import { json, route } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/me/profile — the caller's own employee record, unmasked. */
export const GET = route(async () => json(await profileService.get(await requireEmployee())));
