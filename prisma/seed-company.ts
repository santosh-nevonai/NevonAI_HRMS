/**
 * Company seed: the employer profile and location-specific / optional holidays. Idempotent.
 * Holiday dates are illustrative; HR should confirm the official list for each location.
 */
import { COMPANY } from '../src/constants/company';
import type { PrismaClient } from '../src/server/db/generated/client';

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

// Company-wide holidays for 2027 (the 2026 list and 1 and 26 Jan 2027 are seeded with Me), plus regional and optional ones.
const HOLIDAYS: { date: string; name: string; location?: string; optional?: boolean }[] = [
  { date: '2026-12-24', name: 'Christmas Eve', optional: true },
  { date: '2026-12-31', name: 'New Year’s Eve', optional: true },
  { date: '2027-03-22', name: 'Holi' },
  { date: '2027-04-07', name: 'Ugadi', location: 'Bengaluru' },
  { date: '2027-04-07', name: 'Gudi Padwa', location: 'Pune' },
  { date: '2027-04-07', name: 'Gudi Padwa', location: 'Mumbai' },
  { date: '2027-05-01', name: 'Maharashtra Day', location: 'Pune' },
  { date: '2027-05-01', name: 'Maharashtra Day', location: 'Mumbai' },
  { date: '2027-08-16', name: 'Independence Day (observed)', optional: true },
  { date: '2027-10-29', name: 'Diwali' },
  { date: '2027-11-01', name: 'Kannada Rajyotsava', location: 'Bengaluru' },
  { date: '2027-12-25', name: 'Christmas Day' },
];

export async function seedCompany(db: PrismaClient) {
  if (!(await db.companyProfile.findUnique({ where: { id: 1 } }))) {
    await db.companyProfile.create({
      data: {
        id: 1, legalName: COMPANY.legalName, shortName: 'NevonAI', addressLine1: COMPANY.addressLines[0], city: 'Bengaluru', state: 'Karnataka', postalCode: '560103',
        pfEstablishment: COMPANY.pfEstablishment, financialYearStart: 4,
      },
    });
  }
  let added = 0;
  for (const h of HOLIDAYS) {
    const location = h.location ?? null;
    if (await db.holiday.findFirst({ where: { date: d(h.date), location } })) continue;
    await db.holiday.create({ data: { date: d(h.date), name: h.name, location, optional: h.optional ?? false } });
    added++;
  }
  console.log(`✓ Company: profile, ${added} new holidays (regional and optional)`);
}
