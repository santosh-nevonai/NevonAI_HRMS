import { describe, expect, it, vi } from 'vitest';

const mockDb = vi.hoisted(() => ({
  geofence: { findMany: vi.fn() },
  attendanceRecord: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  regularization: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('@/server/db/client', () => ({ db: mockDb }));

import { clockText } from '@/lib/utils';
import { dateOnly, istDate, istInstant, istTime } from '@/server/lib/dates';
import { attendanceService, computeLastWeek, dayEndAutoClockOut, isAutoClosed, present } from '@/server/services/me/attendance.service';

describe('attendance auto clock-out & missed punch', () => {
  it('marks today open session as open and counts minutes until now', () => {
    const workDate = dateOnly('2026-12-18');
    const clockInAt = istInstant('2026-12-18', '09:00');
    const now = istInstant('2026-12-18', '11:30').getTime();

    const row = present(
      { id: '1', workDate, clockInAt, clockOutAt: null, source: 'WEB', insideGeofence: true, distanceM: 20, geofence: { name: 'HQ' } },
      now,
      '2026-12-18',
    );

    expect(row.open).toBe(true);
    expect(row.missedPunch).toBe(false);
    expect(row.minutes).toBe(150);
  });

  it('stops counting past-day open sessions and flags them as missedPunch', () => {
    const workDate = dateOnly('2026-12-01');
    const clockInAt = istInstant('2026-12-01', '20:15');
    const now = istInstant('2026-12-18', '11:19').getTime();

    const row = present(
      { id: '2', workDate, clockInAt, clockOutAt: null, source: 'WEB', insideGeofence: false, distanceM: 11500, geofence: { name: 'HQ' } },
      now,
      '2026-12-18',
    );

    expect(row.open).toBe(false);
    expect(row.missedPunch).toBe(true);
    expect(row.minutes).toBe(0);
    expect(row.clockOutLocal).toBeNull();
  });

  it('auto-closes at 23:59:59 IST and flags auto-closed records for regularization', () => {
    const workDate = dateOnly('2026-12-01');
    const clockInAt = istInstant('2026-12-01', '09:30');
    const autoOut = dayEndAutoClockOut(workDate, clockInAt);

    expect(isAutoClosed(autoOut)).toBe(true);

    const row = present(
      { id: '3', workDate, clockInAt, clockOutAt: autoOut, source: 'WEB', insideGeofence: true, distanceM: 10, geofence: { name: 'HQ' } },
      istInstant('2026-12-18', '11:19').getTime(),
      '2026-12-18',
    );

    expect(row.open).toBe(false);
    expect(row.missedPunch).toBe(true);
    expect(row.minutes).toBe(0);
    expect(row.clockOutLocal).toBeNull();
  });

  it('treats normal clock-outs as completed without missedPunch', () => {
    const workDate = dateOnly('2026-12-17');
    const clockInAt = istInstant('2026-12-17', '09:00');
    const clockOutAt = istInstant('2026-12-17', '18:00');

    expect(isAutoClosed(clockOutAt)).toBe(false);

    const row = present(
      { id: '4', workDate, clockInAt, clockOutAt, source: 'WEB', insideGeofence: true, distanceM: 10, geofence: { name: 'HQ' } },
      istInstant('2026-12-18', '11:19').getTime(),
      '2026-12-18',
    );

    expect(row.open).toBe(false);
    expect(row.missedPunch).toBe(false);
    expect(row.minutes).toBe(540);
    expect(row.clockOutLocal).toBe('18:00');
  });

  it('computes last week daily average from completed sessions only (HRMS-03)', () => {
    const now = istInstant('2026-12-18', '11:30').getTime();
    const items = [
      // Completed 8h (480m) on Mon 7 Dec
      present(
        { id: '1', workDate: dateOnly('2026-12-07'), clockInAt: istInstant('2026-12-07', '09:00'), clockOutAt: istInstant('2026-12-07', '17:00'), source: 'WEB', insideGeofence: true, distanceM: 10, geofence: null },
        now,
        '2026-12-18',
      ),
      // Completed 9h (540m) on Tue 8 Dec
      present(
        { id: '2', workDate: dateOnly('2026-12-08'), clockInAt: istInstant('2026-12-08', '09:30'), clockOutAt: istInstant('2026-12-08', '18:30'), source: 'WEB', insideGeofence: true, distanceM: 10, geofence: null },
        now,
        '2026-12-18',
      ),
      // Auto-closed missed punch on Wed 9 Dec — excluded from average
      present(
        { id: '3', workDate: dateOnly('2026-12-09'), clockInAt: istInstant('2026-12-09', '09:00'), clockOutAt: dayEndAutoClockOut(dateOnly('2026-12-09'), istInstant('2026-12-09', '09:00')), source: 'WEB', insideGeofence: true, distanceM: 10, geofence: null },
        now,
        '2026-12-18',
      ),
    ];

    const stats = computeLastWeek(items, '2026-12-18');
    expect(stats.from).toBe('2026-12-07');
    expect(stats.to).toBe('2026-12-13');
    expect(stats.averageMinutes).toBe(510); // (480 + 540) / 2
    expect(stats.days.find(d => d.date === '2026-12-09')?.minutes).toBe(0);
  });

  it('blocks clock-in outside geofence unless WFH regularization is approved (HRMS-04)', async () => {
    mockDb.attendanceRecord.findMany.mockResolvedValueOnce([]);
    mockDb.attendanceRecord.findFirst.mockResolvedValueOnce(null);
    mockDb.geofence.findMany.mockResolvedValueOnce([{ id: 'gf-1', name: 'Bengaluru HQ', latitude: 12.9716, longitude: 77.5946, radiusM: 200 }]);
    mockDb.regularization.findFirst.mockResolvedValueOnce(null);

    const me = { employee: { id: 'emp-1' }, userId: 'u-1', role: { key: 'EMPLOYEE', name: 'Employee' }, name: 'Test User' } as never;
    const req = new Request('http://localhost/api/me/attendance/clock-in', { method: 'POST' });

    // ~11.5 km away from Bengaluru HQ
    await expect(attendanceService.clockIn(me, { latitude: 13.07, longitude: 77.5946, accuracy: 20 }, req)).rejects.toThrow(/Clock-in blocked/i);
  });

  it('formats IST times consistently across UTC/IST boundaries (HRMS-05)', () => {
    const utc1800 = new Date('2026-12-04T18:00:00.000Z'); // 11:30 PM IST on 4 Dec
    expect(istDate(utc1800)).toBe('2026-12-04');
    expect(istTime(utc1800)).toBe('23:30');
    expect(clockText(istTime(utc1800))).toBe('11:30 PM');

    const utc0330 = new Date('2026-12-04T03:30:00.000Z'); // 9:00 AM IST on 4 Dec
    expect(istDate(utc0330)).toBe('2026-12-04');
    expect(istTime(utc0330)).toBe('09:00');
    expect(clockText(istTime(utc0330))).toBe('9:00 AM');
  });
});
