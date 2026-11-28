import { z } from 'zod';

/* Request bodies shared by more than one Time & leave route (route files may only export handlers). */

/** A real calendar date (rejects 2026-02-31). */
export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine(v => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; }, 'Not a real date');
/** A real calendar month, 01–12. */
export const isoMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');

export const decisionBody = z.object({
  decision: z.enum(['approve', 'reject', 'partial']),
  remarks: z.string().trim().max(500).optional(),
  dates: z.array(isoDay).max(31).optional(),
});

export const geofenceBody = z.object({
  name: z.string().trim().min(2).max(120), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  radiusM: z.number().int().min(25).max(5000), isActive: z.boolean().optional(),
});

export const shiftBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,10}$/, 'Use up to 10 letters or digits'),
  name: z.string().trim().min(2).max(80), startTime: hhmm, endTime: hhmm,
  graceMinutes: z.number().int().min(0).max(120), isActive: z.boolean().optional(),
});
