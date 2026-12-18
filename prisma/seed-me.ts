/* Seed data for the Me (self-service) tables. Called from prisma/seed.ts; idempotent. */
import { holidays as demoHolidays, leaveTypes as demoLeaveTypes, workWeek } from '../src/constants/demo-data';
import { claims as sampleClaims, employeeDocuments, employees, loans as sampleLoans } from '../src/constants/hrms-data';
import { computePayslip } from '../src/lib/payroll-calc';
import { Prisma } from '../src/server/db/generated/client';
import type { PrismaClient } from '../src/server/db/generated/client';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
/** IST wall-clock → UTC instant. */
const ist = (iso: string, hhmm: string) => new Date(new Date(`${iso}T${hhmm}:00.000Z`).getTime() - 5.5 * 3_600_000);
const to24h = (t: string) => { const [, h, m, ap] = t.match(/(\d+):(\d+)\s*(AM|PM)/)!; const hh = (Number(h) % 12) + (ap === 'PM' ? 12 : 0); return `${String(hh).padStart(2, '0')}:${m}`; };

const HOLIDAYS = [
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
  ...demoHolidays.map(h => ({ date: h.date, name: h.name })),
];
const GEOFENCES = [
  { name: 'Bengaluru HQ', city: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, radiusM: 200 },
  { name: 'Pune office', city: 'Pune', latitude: 18.5204, longitude: 73.8567, radiusM: 150 },
  { name: 'Mumbai office', city: 'Mumbai', latitude: 19.076, longitude: 72.8777, radiusM: 150 },
  { name: 'Delhi office', city: 'Delhi', latitude: 28.6139, longitude: 77.209, radiusM: 150 },
  { name: 'Kolkata office', city: 'Kolkata', latitude: 22.5726, longitude: 88.3639, radiusM: 150 },
];
const LEAVE_CODES: Record<string, { code: string; quota: number }> = {
  'Casual leave': { code: 'CL', quota: 12 }, 'Sick leave': { code: 'SL', quota: 10 }, 'Earned leave': { code: 'EL', quota: 18 }, 'Compensatory off': { code: 'CO', quota: 0 },
};
/** Birthdays shown on Home (Ananya today, then Arjun, Meera, Vikram, Nisha); others spread through the year. */
const BIRTHDAYS: Record<string, string> = {
  'NV-012': '1990-11-27', 'NV-014': '1994-11-30', 'NV-015': '1995-12-02', 'NV-017': '1996-12-12', 'NV-018': '1997-12-16',
  'NV-001': '1991-03-14', 'NV-010': '1979-06-21', 'NV-011': '1983-01-09', 'NV-013': '1986-07-30', 'NV-016': '1985-04-18',
  'NV-019': '1992-09-05', 'NV-020': '1996-02-11', 'NV-021': '1999-05-23', 'NV-022': '1997-08-08', 'NV-023': '1984-10-15', 'NV-024': '1995-03-28',
};
const CLAIM_CATEGORY: Record<string, 'TRAVEL' | 'INTERNET' | 'MEALS' | 'LEARNING' | 'EQUIPMENT'> = { Travel: 'TRAVEL', Internet: 'INTERNET', Meals: 'MEALS', Learning: 'LEARNING', Equipment: 'EQUIPMENT' };
const LOAN_TYPE: Record<string, 'SALARY_ADVANCE' | 'PERSONAL_LOAN' | 'RELOCATION_ADVANCE'> = { 'Salary advance': 'SALARY_ADVANCE', 'Personal loan': 'PERSONAL_LOAN', 'Relocation advance': 'RELOCATION_ADVANCE' };
const DOC_CATEGORY = (kind: string, name: string) => name.startsWith('Address') ? 'ADDRESS_PROOF' as const : kind === 'ID proof' ? 'ID_PROOF' as const : kind === 'Certificate' ? 'CERTIFICATE' as const : kind === 'Contract' ? 'CONTRACT' as const : 'OTHER' as const;

/** Small deterministic jitter so sample attendance looks real but is the same on every run. */
const jitter = (seed: string, range: number) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % (range * 2 + 1)) - range; };
const addMinutes = (hhmm: string, mins: number) => { const t = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) + mins; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

export async function seedMe(db: PrismaClient, employeeIds: Map<string, string>) {
  for (const h of HOLIDAYS) {
    const existing = await db.holiday.findFirst({ where: { date: d(h.date), location: null } });
    if (!existing) await db.holiday.create({ data: { date: d(h.date), name: h.name } });
  }

  const fenceByCity = new Map<string, string>();
  for (const g of GEOFENCES) {
    const existing = await db.geofence.findFirst({ where: { name: g.name } });
    const row = existing ?? await db.geofence.create({ data: { name: g.name, latitude: g.latitude, longitude: g.longitude, radiusM: g.radiusM } });
    fenceByCity.set(g.city, row.id);
  }

  const typeIds = new Map<string, string>();
  for (const t of demoLeaveTypes) {
    const meta = LEAVE_CODES[t.name];
    const row = await db.leaveType.upsert({ where: { code: meta.code }, create: { code: meta.code, name: t.name, color: t.color, annualQuota: meta.quota, carryForward: meta.code === 'EL' }, update: { name: t.name, color: t.color } });
    typeIds.set(meta.code, row.id);
  }

  // Opening balances for 2026 that match the balances the UI showed (CL 6, SL 5, EL 8, CO 1).
  const samirId = employeeIds.get('NV-001')!;
  for (const [code, id] of employeeIds) {
    if (await db.leaveLedgerEntry.count({ where: { employeeId: id, year: 2026 } })) continue;
    for (const t of demoLeaveTypes) {
      const meta = LEAVE_CODES[t.name];
      const opening = t.balance + (code === 'NV-001' && meta.code === 'CL' ? 1 : 0);
      await db.leaveLedgerEntry.create({ data: { employeeId: id, leaveTypeId: typeIds.get(meta.code)!, year: 2026, days: opening, reason: 'ACCRUAL', note: 'Opening balance (sample data)' } });
    }
  }
  // Samir's approved casual leave on 12 Nov (already deducted).
  if (!(await db.leaveRequest.count({ where: { employeeId: samirId } }))) {
    const leave = await db.leaveRequest.create({ data: { employeeId: samirId, leaveTypeId: typeIds.get('CL')!, fromDate: d('2026-11-12'), toDate: d('2026-11-12'), days: 1, reason: 'Personal appointment', status: 'APPROVED' } });
    await db.leaveLedgerEntry.create({ data: { employeeId: samirId, leaveTypeId: typeIds.get('CL')!, year: 2026, days: -1, reason: 'LEAVE_TAKEN', leaveRequestId: leave.id } });
  }

  for (const e of employees) {
    if (BIRTHDAYS[e.id]) await db.employee.update({ where: { code: e.id }, data: { dateOfBirth: d(BIRTHDAYS[e.id]) } });
  }

  // Attendance: weekdays 2–26 Nov 2026. Samir's 16–20 Nov match the "Average work hours" sample.
  const days: string[] = [];
  for (let day = d('2026-11-02'); day <= d('2026-11-26'); day.setUTCDate(day.getUTCDate() + 1)) {
    const iso = day.toISOString().slice(0, 10);
    if (![0, 6].includes(day.getUTCDay()) && !HOLIDAYS.some(h => h.date === iso)) days.push(iso);
  }
  const samirWeek = new Map(workWeek.map(w => [`2026-11-${w.date.slice(4).padStart(2, '0')}`, w]));
  let attendanceRows = 0;
  for (const e of employees) {
    const id = employeeIds.get(e.id)!;
    if (await db.attendanceRecord.count({ where: { employeeId: id } })) continue;
    const fence = fenceByCity.get(e.location) ?? null;
    const rows = days.filter(day => !(e.id === 'NV-001' && day === '2026-11-12')).map(day => {
      const sample = e.id === 'NV-001' ? samirWeek.get(day) : undefined;
      const inAt = sample ? to24h(sample.clockIn) : addMinutes('09:00', jitter(e.id + day, 18));
      const outAt = sample ? to24h(sample.clockOut) : addMinutes(inAt, 540 + jitter(day + e.id, 25));
      return { employeeId: id, workDate: d(day), clockInAt: ist(day, inAt), clockOutAt: ist(day, outAt), source: fence ? 'WEB' as const : 'WEB' as const, geofenceId: fence, insideGeofence: fence ? true : null, distanceM: fence ? 40 + Math.abs(jitter(day, 60)) : null };
    });
    await db.attendanceRecord.createMany({ data: rows });
    attendanceRows += rows.length;
  }

  // Payslips: September and October published; November is a draft until the 30 Nov payroll run.
  const periods = [{ period: '2026-09', payDate: '2026-09-30', published: true }, { period: '2026-10', payDate: '2026-10-31', published: true }, { period: '2026-11', payDate: '2026-11-30', published: false }];
  for (const e of employees) {
    for (const p of periods) {
      const slip = computePayslip(e.ctc);
      await db.payslip.upsert({
        where: { employeeId_period: { employeeId: employeeIds.get(e.id)!, period: p.period } },
        create: { employeeId: employeeIds.get(e.id)!, period: p.period, payDate: d(p.payDate), gross: slip.gross, deductions: slip.deductions, net: slip.net, lines: slip.lines as unknown as Prisma.InputJsonValue, publishedAt: p.published ? d(p.payDate) : null },
        update: {},
      });
    }
  }

  // Only settled claims and active/closed loans are seeded; pending ones would need live approval requests.
  for (const c of sampleClaims.filter(c => c.status === 'Approved' || c.status === 'Paid')) {
    await db.claim.upsert({
      where: { reference: c.id },
      create: { reference: c.id, employeeId: employeeIds.get(c.employeeId)!, category: CLAIM_CATEGORY[c.category] ?? 'OTHER', expenseDate: d(c.date), amount: c.amount, note: c.note, status: c.status === 'Paid' ? 'PAID' : 'APPROVED', paidAt: c.status === 'Paid' ? d('2026-10-31') : null },
      update: {},
    });
  }
  for (const l of sampleLoans.filter(l => l.status !== 'Requested')) {
    await db.loan.upsert({
      where: { reference: l.id },
      create: { reference: l.id, employeeId: employeeIds.get(l.employeeId)!, type: LOAN_TYPE[l.type] ?? 'SALARY_ADVANCE', amount: l.amount, tenureMonths: l.tenure, emi: l.emi, instalmentsPaid: l.paid, status: l.status === 'Closed' ? 'CLOSED' : 'ACTIVE' },
      update: {},
    });
  }

  if (!(await db.employeeDocument.count({ where: { employeeId: samirId } }))) {
    await db.employeeDocument.createMany({
      data: employeeDocuments.map(doc => ({ employeeId: samirId, title: doc.name, category: DOC_CATEGORY(doc.kind, doc.name), status: doc.verified ? 'VERIFIED' as const : 'PENDING' as const, createdAt: d(doc.uploaded) })),
    });
  }

  console.log(`✓ Me data: ${HOLIDAYS.length} holidays, ${GEOFENCES.length} geofences, ${demoLeaveTypes.length} leave types with 2026 balances, ${attendanceRows} new attendance records, payslips Sep–Nov, sample claims, loans and documents`);
}
