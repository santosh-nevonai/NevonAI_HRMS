import { z } from 'zod';
import { isoDay } from './time';

const optionalText = (max: number) => z.string().trim().max(max).nullish();

export const companyProfileBody = z.object({
  legalName: z.string().trim().min(2).max(160),
  shortName: z.string().trim().min(2).max(60),
  addressLine1: z.string().trim().min(3).max(160),
  addressLine2: optionalText(160),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit PIN code.'),
  pan: z.string().trim().regex(/^([A-Za-z]{5}\d{4}[A-Za-z])?$/, 'Enter a valid PAN, e.g. AAACN1234F.').nullish(),
  tan: z.string().trim().regex(/^([A-Za-z]{4}\d{5}[A-Za-z])?$/, 'Enter a valid TAN, e.g. BLRN01234E.').nullish(),
  pfEstablishment: z.string().trim().regex(/^([A-Za-z]{2}\/[A-Za-z]{3}\/\d{5,7}(\/\d{3})?)?$/, 'Enter the EPFO establishment code, e.g. KN/BNG/0012345.').nullish(),
  esiEmployerCode: z.string().trim().regex(/^(\d{17})?$/, 'The ESI employer code is 17 digits.').nullish(),
  financialYearStart: z.union([z.literal(1), z.literal(4)]),
});

export const holidayBody = z.object({
  date: isoDay,
  name: z.string().trim().min(2).max(120),
  location: z.string().trim().max(80).nullish(),
  optional: z.boolean().optional(),
});

export const directoryQuery = z.object({
  search: z.string().trim().max(80).optional(),
  department: z.uuid().optional(),
  location: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const holidayQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  location: z.string().trim().max(80).optional(),
});

export const birthdayQuery = z.object({ upcoming: z.coerce.number().int().min(1).max(366).default(30) });
