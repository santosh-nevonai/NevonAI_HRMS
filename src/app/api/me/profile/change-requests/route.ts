import { z } from 'zod';
import { requireEmployee } from '@/server/services/me/common';
import { profileService } from '@/server/services/me/profile.service';
import { json, readJson, route } from '@/server/http';

const body = z.object({
  changes: z.object({
    phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional(),
    location: z.string().trim().min(2).max(80).optional(),
    bankAccount: z.string().trim().regex(/^[0-9]{9,18}$/, 'Bank account numbers are 9–18 digits').optional(),
    bankIfsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code').optional(),
    pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter a valid PAN').optional(),
    uan: z.string().trim().regex(/^[0-9]{12}$/, 'UAN is 12 digits').optional(),
  }),
  reason: z.string().trim().min(3).max(500),
});

/** POST /api/me/profile/change-requests — sent to HR for verification; the record changes only after approval. */
export const POST = route(async request => {
  const me = await requireEmployee('create');
  return json(await profileService.requestChange(me, await readJson(request, body), request), { status: 201 });
});
