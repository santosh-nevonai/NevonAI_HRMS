/**
 * Idempotent 2026 holiday calendar sync:
 * Ensures all 15 official 2026 company holidays exist with exact dates and names,
 * and removes the incorrect 2026-11-09 "Diwali" entry if present.
 *
 * Run locally:   npx tsx prisma/fix-holidays-2026.ts
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/server/db/generated/client';

const HOLIDAYS_2026: { date: string; name: string }[] = [
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-03-04', name: 'Holi' },
  { date: '2026-03-26', name: 'Ram Navami' },
  { date: '2026-03-31', name: 'Mahavir Jayanti' },
  { date: '2026-04-03', name: 'Good Friday' },
  { date: '2026-05-01', name: 'Buddha Purnima' },
  { date: '2026-05-27', name: 'Bakrid' },
  { date: '2026-06-26', name: 'Muharram' },
  { date: '2026-08-15', name: 'Independence Day' },
  { date: '2026-09-04', name: 'Janmashtami' },
  { date: '2026-10-02', name: 'Gandhi Jayanti' },
  { date: '2026-10-20', name: 'Dussehra' },
  { date: '2026-11-08', name: 'Diwali' },
  { date: '2026-11-24', name: 'Guru Nanak Jayanti' },
  { date: '2026-12-25', name: 'Christmas' },
];

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  // Remove wrong 2026-11-09 Diwali/Govardhan Puja & extra non-policy 2026 dates if seeded earlier
  const removed = await db.holiday.deleteMany({
    where: {
      location: null,
      date: {
        in: [
          new Date('2026-01-01T00:00:00.000Z'),
          new Date('2026-11-09T00:00:00.000Z'),
          new Date('2026-11-11T00:00:00.000Z'),
        ],
      },
    },
  });
  if (removed.count) console.log(`✓ Removed ${removed.count} extra/incorrect 2026 holiday row(s).`);

  let added = 0;
  let updated = 0;
  for (const h of HOLIDAYS_2026) {
    const date = new Date(`${h.date}T00:00:00.000Z`);
    const existing = await db.holiday.findFirst({ where: { date, location: null } });
    if (!existing) {
      await db.holiday.create({ data: { date, name: h.name } });
      added++;
    } else if (existing.name !== h.name) {
      await db.holiday.update({ where: { id: existing.id }, data: { name: h.name } });
      updated++;
    }
  }
  console.log(`✓ Synced 2026 holidays (${added} added, ${updated} updated).`);
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
