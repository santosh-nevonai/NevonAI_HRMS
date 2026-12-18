import { describe, expect, it, vi } from 'vitest';

const mockDb = vi.hoisted(() => ({
  leaveType: { findUnique: vi.fn(), findMany: vi.fn() },
  leaveLedgerEntry: { groupBy: vi.fn() },
  leaveRequest: { groupBy: vi.fn(), findFirst: vi.fn() },
  holiday: { findMany: vi.fn() },
  employee: { findUnique: vi.fn() },
}));
vi.mock('@/server/db/client', () => ({ db: mockDb, Prisma: {} }));

import { istDate, addDays } from '@/server/lib/dates';
import { leaveService } from '@/server/services/me/leave.service';

const me = { employee: { id: 'emp-1' }, userId: 'u-1', role: { key: 'EMPLOYEE', name: 'Employee' }, name: 'Test User' } as never;
const req = new Request('http://localhost/api/me/leave/requests', { method: 'POST' });

describe('leave validation (HRMS-06 & HRMS-08)', () => {
  it('blocks back-dating for non-sick leave (HRMS-08)', async () => {
    mockDb.leaveType.findUnique.mockResolvedValueOnce({ id: 'lt-el', code: 'EL', name: 'Earned leave', isActive: true });
    const yesterday = addDays(istDate(), -1);
    await expect(leaveService.apply(me, { leaveTypeCode: 'EL', from: yesterday, to: yesterday, reason: 'Personal work' }, req))
      .rejects.toThrow(/today or later/i);
  });

  it('blocks sick leave back-dated more than 7 days (HRMS-08)', async () => {
    mockDb.leaveType.findUnique.mockResolvedValueOnce({ id: 'lt-sl', code: 'SL', name: 'Sick leave', isActive: true });
    const eightDaysAgo = addDays(istDate(), -8);
    await expect(leaveService.apply(me, { leaveTypeCode: 'SL', from: eightDaysAgo, to: eightDaysAgo, reason: 'Fever' }, req))
      .rejects.toThrow(/up to 7 days/i);
  });

  it('blocks leave when end date is before start date (HRMS-08)', async () => {
    mockDb.leaveType.findUnique.mockResolvedValueOnce({ id: 'lt-el', code: 'EL', name: 'Earned leave', isActive: true });
    const today = istDate();
    const tomorrow = addDays(today, 1);
    await expect(leaveService.apply(me, { leaveTypeCode: 'EL', from: tomorrow, to: today, reason: 'Trip' }, req))
      .rejects.toThrow(/on or after/i);
  });

  it('blocks applying for a leave type with 0 available balance (HRMS-06)', async () => {
    const today = istDate();
    // Pick a Monday so workingDays >= 1 regardless of today's weekday
    const monday = '2026-12-21';
    mockDb.leaveType.findUnique.mockResolvedValueOnce({ id: 'lt-cl', code: 'CL', name: 'Casual leave', isActive: true });
    mockDb.employee.findUnique.mockResolvedValueOnce({ location: 'Bengaluru' });
    mockDb.holiday.findMany.mockResolvedValueOnce([]);
    mockDb.leaveRequest.findFirst.mockResolvedValueOnce(null);
    mockDb.leaveType.findMany.mockResolvedValueOnce([{ id: 'lt-cl', code: 'CL', name: 'Casual leave', color: '#0ea5d3', isActive: true }]);
    mockDb.leaveLedgerEntry.groupBy.mockResolvedValueOnce([]);
    mockDb.leaveRequest.groupBy.mockResolvedValueOnce([]);

    if (monday >= today) {
      await expect(leaveService.apply(me, { leaveTypeCode: 'CL', from: monday, to: monday, reason: 'Personal' }, req))
        .rejects.toThrow(/Not enough casual leave/i);
    }
  });
});
