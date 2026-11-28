/**
 * Statutory and payroll rules, stored as configuration (statutory_configs.rules) so the client's
 * actual rules can replace these without code changes. Pure module: no database access.
 *
 * DEFAULT_RULES are PLACEHOLDERS based on commonly published Indian figures. They are not statutory
 * advice and must be confirmed by the client before a real payroll is run.
 */
import { z } from 'zod';

const rate = z.number().min(0).max(1);
const money = z.number().min(0).max(100_000_000);

export const statutoryRulesSchema = z.object({
  placeholder: z.boolean(),
  pf: z.object({ employeeRate: rate, employerRate: rate, wageCeiling: money, capAtCeiling: z.boolean() }),
  esi: z.object({ employeeRate: rate, employerRate: rate, grossCeiling: money }),
  pt: z.object({
    /** Office location → state, to pick the professional-tax slab. */
    locationState: z.record(z.string().min(1).max(80), z.string().min(1).max(80)),
    /** Monthly slabs by state: the highest `minGross` not above the month's gross applies. */
    states: z.record(z.string().min(1).max(80), z.object({
      slabs: z.array(z.object({ minGross: money, amount: money })).min(1).max(20),
      februaryAmount: money.optional(),
    })),
  }),
  tds: z.object({
    regime: z.literal('NEW'),
    standardDeduction: money,
    /** Annual taxable income slabs; `upTo: null` is the top slab. */
    slabs: z.array(z.object({ upTo: money.nullable(), rate })).min(1).max(15),
    rebateUpTo: money,
    cessRate: rate,
  }),
  gratuity: z.object({ daysPerYear: z.number().min(0).max(60), divisor: z.number().min(1).max(31), minYears: z.number().min(0).max(10), cap: money }),
  overtime: z.object({ multiplier: z.number().min(0).max(5), hoursPerDay: z.number().min(1).max(24), daysPerMonth: z.number().min(1).max(31) }),
  /** How a day's pay is worked out for loss of pay and part months. */
  lop: z.object({ divisor: z.enum(['WORKING_DAYS', 'CALENDAR_DAYS', 'FIXED_30']) }),
  leaveEncashment: z.object({ leaveCode: z.string().min(1).max(10), divisor: z.number().min(1).max(31), maxDays: z.number().min(0).max(365) }),
});

export type StatutoryRules = z.infer<typeof statutoryRulesSchema>;

export const DEFAULT_RULES: StatutoryRules = {
  placeholder: true,
  pf: { employeeRate: 0.12, employerRate: 0.12, wageCeiling: 15000, capAtCeiling: true },
  esi: { employeeRate: 0.0075, employerRate: 0.0325, grossCeiling: 21000 },
  pt: {
    locationState: { Bengaluru: 'Karnataka', Pune: 'Maharashtra', Mumbai: 'Maharashtra', Delhi: 'Delhi', Kolkata: 'West Bengal' },
    states: {
      Karnataka: { slabs: [{ minGross: 0, amount: 0 }, { minGross: 25000, amount: 200 }] },
      Maharashtra: { slabs: [{ minGross: 0, amount: 0 }, { minGross: 7501, amount: 175 }, { minGross: 10001, amount: 200 }], februaryAmount: 300 },
      'West Bengal': { slabs: [{ minGross: 0, amount: 0 }, { minGross: 10001, amount: 110 }, { minGross: 15001, amount: 130 }, { minGross: 25001, amount: 150 }, { minGross: 40001, amount: 200 }] },
      Delhi: { slabs: [{ minGross: 0, amount: 0 }] },
    },
  },
  tds: {
    regime: 'NEW', standardDeduction: 75000,
    slabs: [{ upTo: 400000, rate: 0 }, { upTo: 800000, rate: 0.05 }, { upTo: 1200000, rate: 0.1 }, { upTo: 1600000, rate: 0.15 }, { upTo: 2000000, rate: 0.2 }, { upTo: 2400000, rate: 0.25 }, { upTo: null, rate: 0.3 }],
    rebateUpTo: 1200000, cessRate: 0.04,
  },
  gratuity: { daysPerYear: 15, divisor: 26, minYears: 5, cap: 2000000 },
  overtime: { multiplier: 2, hoursPerDay: 8, daysPerMonth: 26 },
  lop: { divisor: 'WORKING_DAYS' },
  leaveEncashment: { leaveCode: 'EL', divisor: 26, maxDays: 30 },
};

/* ───────── Salary structures ───────── */

export const componentCalcSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('PERCENT_OF_CTC'), percent: z.number().min(0).max(100) }),
  z.object({ kind: z.literal('PERCENT_OF_BASIC'), percent: z.number().min(0).max(200) }),
  z.object({ kind: z.literal('FIXED_ANNUAL'), amount: money }),
  z.object({ kind: z.literal('BALANCE') }),
]);
export const structureComponentSchema = z.object({
  code: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,19}$/, 'Codes are 2–20 capital letters, digits or underscores.'),
  name: z.string().trim().min(2).max(60),
  calc: componentCalcSchema,
  taxable: z.boolean(),
});
export const structureComponentsSchema = z.array(structureComponentSchema).min(1).max(15).superRefine((list, ctx) => {
  if (list.filter(c => c.code === 'BASIC').length !== 1) ctx.addIssue({ code: 'custom', message: 'A structure needs exactly one BASIC component.' });
  const basic = list.find(c => c.code === 'BASIC');
  if (basic && basic.calc.kind !== 'PERCENT_OF_CTC' && basic.calc.kind !== 'FIXED_ANNUAL') ctx.addIssue({ code: 'custom', message: 'BASIC must be a percentage of CTC or a fixed amount.' });
  if (list.filter(c => c.calc.kind === 'BALANCE').length !== 1) ctx.addIssue({ code: 'custom', message: 'A structure needs exactly one balancing component.' });
  if (new Set(list.map(c => c.code)).size !== list.length) ctx.addIssue({ code: 'custom', message: 'Component codes must be unique.' });
});
export type StructureComponent = z.infer<typeof structureComponentSchema>;
