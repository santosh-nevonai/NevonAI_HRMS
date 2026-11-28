import { describe, expect, it } from 'vitest';
import { addDays, distanceMetres, istDate, istInstant, istTime, nextBirthday, weekStart, workingDays } from '@/server/lib/dates';

describe('IST calendar helpers', () => {
  it('uses the India date, not UTC, near midnight', () => {
    expect(istDate(new Date('2026-11-26T19:00:00Z'))).toBe('2026-11-27'); // 00:30 IST
    expect(istDate(new Date('2026-11-26T18:00:00Z'))).toBe('2026-11-26'); // 23:30 IST
  });
  it('round-trips IST wall-clock times', () => {
    const instant = istInstant('2026-11-27', '09:05');
    expect(instant.toISOString()).toBe('2026-11-27T03:35:00.000Z');
    expect(istTime(instant)).toBe('09:05');
  });
  it('finds the Monday of a week', () => {
    expect(weekStart('2026-11-27')).toBe('2026-11-23'); // Friday → Monday
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // Sunday belongs to the week before
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('workingDays (leave day count)', () => {
  const none = new Set<string>();
  it('skips weekends', () => {
    expect(workingDays('2026-11-27', '2026-11-30', none)).toBe(2); // Fri + Mon
    expect(workingDays('2026-11-28', '2026-11-29', none)).toBe(0); // Sat–Sun
  });
  it('skips holidays', () => {
    expect(workingDays('2026-12-21', '2026-12-25', new Set(['2026-12-25']))).toBe(4);
  });
});

describe('distanceMetres (geofence)', () => {
  it('is zero at the same point and about right across Bengaluru', () => {
    expect(distanceMetres(12.9716, 77.5946, 12.9716, 77.5946)).toBe(0);
    const d = distanceMetres(12.9716, 77.5946, 12.9352, 77.6245); // MG Road → Koramangala ≈ 5.1 km
    expect(d).toBeGreaterThan(4800);
    expect(d).toBeLessThan(5400);
  });
});

describe('nextBirthday', () => {
  it('returns this year’s date when it is today or still ahead', () => {
    expect(nextBirthday('1990-11-30', '2026-11-27')).toBe('2026-11-30');
    expect(nextBirthday('1990-11-27', '2026-11-27')).toBe('2026-11-27');
  });
  it('rolls into next year once passed', () => {
    expect(nextBirthday('1990-01-05', '2026-11-27')).toBe('2027-01-05');
  });
  it('moves 29 Feb to 28 Feb outside leap years', () => {
    expect(nextBirthday('1996-02-29', '2026-11-27')).toBe('2027-02-28');
    expect(nextBirthday('1996-02-29', '2027-12-01')).toBe('2028-02-29');
  });
});
