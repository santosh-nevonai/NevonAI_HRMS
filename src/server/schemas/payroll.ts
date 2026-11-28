import { z } from 'zod';
import { statutoryRulesSchema, structureComponentsSchema } from '../payroll/rules';
import { isoDay, isoMonth } from './time';

export const createRunBody = z.object({ period: isoMonth });
export const stepParam = z.enum(['lock', 'unlock', 'compute', 'review', 'approve', 'disburse']);

export const structureBody = z.object({
  name: z.string().trim().min(3).max(80),
  grades: z.array(z.string().trim().regex(/^L\d{1,2}$/i, 'Grades look like L3.')).max(20),
  department: z.string().trim().max(120).nullish(),
  components: structureComponentsSchema,
  isActive: z.boolean().optional(),
});

export const previewBody = z.object({
  structureId: z.uuid().optional(),
  components: structureComponentsSchema.optional(),
  annualCtc: z.number().min(1).max(1_000_000_000),
  location: z.string().trim().max(80).nullish(),
}).refine(v => v.structureId || v.components, 'Choose a structure.');

export const compensationBody = z.object({
  annualCtc: z.number().min(1).max(1_000_000_000),
  structureId: z.uuid(),
  effectiveFrom: isoDay,
  reason: z.string().trim().min(3).max(300),
});

export const rulesBody = z.object({
  effectiveFrom: isoDay,
  note: z.string().trim().min(3).max(300),
  rules: statutoryRulesSchema,
});

export const markFiledBody = z.object({ challanRef: z.string().trim().min(3).max(60), filedOn: isoDay });
export const settlementBody = z.object({ employeeId: z.uuid() });
export const clearanceBody = z.object({ done: z.boolean(), note: z.string().trim().max(300).optional() });
export const claimsQuery = z.object({ stage: z.enum(['queue', 'all']).default('queue') });
