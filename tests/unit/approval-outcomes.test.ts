import { describe, expect, it } from 'vitest';
import { applyOutcome, validatePartialDates } from '@/server/services/approval-outcomes';
import type { Prisma } from '@/server/db/generated/client';

/** Minimal in-memory stand-in for a Prisma transaction: records every write. */
function fakeTx(rows: Record<string, Record<string, unknown>>) {
  const writes: { model: string; op: string; data: Record<string, unknown> }[] = [];
  const model = (name: string) => ({
    findUniqueOrThrow: async ({ where }: { where: { id: string } }) => { const r = rows[`${name}:${where.id}`]; if (!r) throw new Error('not found'); return r; },
    findFirst: async () => rows[`${name}:first`] ?? null,
    update: async ({ data }: { data: Record<string, unknown> }) => { writes.push({ model: name, op: 'update', data }); return data; },
    create: async ({ data }: { data: Record<string, unknown> }) => { writes.push({ model: name, op: 'create', data }); return data; },
  });
  const tx = { leaveRequest: model('leaveRequest'), leaveLedgerEntry: model('leaveLedgerEntry'), regularization: model('regularization'), attendanceRecord: model('attendanceRecord'), claim: model('claim'), loan: model('loan'), overtimeEntry: model('overtimeEntry') };
  return { tx: tx as unknown as Prisma.TransactionClient, writes };
}

const leave = { id: 'L1', employeeId: 'E1', leaveTypeId: 'CL', fromDate: new Date('2026-12-22T00:00:00Z'), toDate: new Date('2026-12-24T00:00:00Z'), days: 3 };

describe('applyOutcome', () => {
  it('approving leave marks it approved and deducts all days from the ledger', async () => {
    const { tx, writes } = fakeTx({ 'leaveRequest:L1': leave });
    await applyOutcome(tx, 'leave_request', 'L1', 'APPROVED', null);
    expect(writes).toEqual([
      { model: 'leaveRequest', op: 'update', data: { status: 'APPROVED', approvedDays: 3, approvedDates: undefined } },
      { model: 'leaveLedgerEntry', op: 'create', data: { employeeId: 'E1', leaveTypeId: 'CL', year: 2026, days: -3, reason: 'LEAVE_TAKEN', leaveRequestId: 'L1' } },
    ]);
  });

  it('partial approval deducts only the approved dates', async () => {
    const { tx, writes } = fakeTx({ 'leaveRequest:L1': leave });
    await applyOutcome(tx, 'leave_request', 'L1', 'PARTIALLY_APPROVED', ['2026-12-22', '2026-12-23']);
    expect(writes[0].data).toMatchObject({ status: 'PARTIALLY_APPROVED', approvedDays: 2, approvedDates: ['2026-12-22', '2026-12-23'] });
    expect(writes[1].data).toMatchObject({ days: -2, reason: 'LEAVE_TAKEN' });
  });

  it('rejected leave takes nothing from the balance', async () => {
    const { tx, writes } = fakeTx({ 'leaveRequest:L1': leave });
    await applyOutcome(tx, 'leave_request', 'L1', 'REJECTED', null);
    expect(writes).toEqual([{ model: 'leaveRequest', op: 'update', data: { status: 'REJECTED' } }]);
  });

  it('an approved missed punch creates that day’s attendance from the requested IST times', async () => {
    const reg = { id: 'R1', employeeId: 'E2', workDate: new Date('2026-11-18T00:00:00Z'), kind: 'MISSED_PUNCH', requestedIn: '06:05', requestedOut: '15:10' };
    const { tx, writes } = fakeTx({ 'regularization:R1': reg });
    await applyOutcome(tx, 'regularization', 'R1', 'APPROVED', null);
    const created = writes.find(w => w.model === 'attendanceRecord')!;
    expect(created.op).toBe('create');
    expect((created.data.clockInAt as Date).toISOString()).toBe('2026-11-18T00:35:00.000Z'); // 06:05 IST
    expect((created.data.clockOutAt as Date).toISOString()).toBe('2026-11-18T09:40:00.000Z'); // 15:10 IST
    expect(created.data.source).toBe('REGULARIZED');
  });

  it('an approved wrong-time request corrects the existing record', async () => {
    const reg = { id: 'R2', employeeId: 'E2', workDate: new Date('2026-11-18T00:00:00Z'), kind: 'WRONG_TIME', requestedIn: null, requestedOut: '18:30' };
    const existing = { id: 'A1', clockInAt: new Date('2026-11-18T03:30:00Z'), clockOutAt: new Date('2026-11-18T08:00:00Z') };
    const { tx, writes } = fakeTx({ 'regularization:R2': reg, 'attendanceRecord:first': existing });
    await applyOutcome(tx, 'regularization', 'R2', 'APPROVED', null);
    const updated = writes.find(w => w.model === 'attendanceRecord')!;
    expect(updated.op).toBe('update');
    expect((updated.data.clockInAt as Date).toISOString()).toBe('2026-11-18T03:30:00.000Z'); // unchanged
    expect((updated.data.clockOutAt as Date).toISOString()).toBe('2026-11-18T13:00:00.000Z'); // 18:30 IST
  });

  it('an approved advance becomes active with an EMI', async () => {
    const { tx, writes } = fakeTx({ 'loan:N1': { id: 'N1', amount: 50000, tenureMonths: 6 } });
    await applyOutcome(tx, 'loan', 'N1', 'APPROVED', null);
    expect(writes[0].data).toEqual({ status: 'ACTIVE', emi: 8333.33 });
  });

  it('claims and overtime follow the decision', async () => {
    const { tx, writes } = fakeTx({});
    await applyOutcome(tx, 'claim', 'C1', 'APPROVED', null);
    await applyOutcome(tx, 'overtime', 'O1', 'REJECTED', null);
    expect(writes.map(w => [w.model, w.data.status])).toEqual([['claim', 'APPROVED'], ['overtimeEntry', 'REJECTED']]);
  });

  it('refuses unknown subjects rather than silently doing nothing', async () => {
    const { tx } = fakeTx({});
    await expect(applyOutcome(tx, 'mystery', 'X', 'APPROVED', null)).rejects.toThrow(/No approval outcome/);
  });
});

describe('validatePartialDates', () => {
  const { tx } = fakeTx({ 'leaveRequest:L1': leave });
  it('accepts a subset of working days, sorted and de-duplicated', async () => {
    expect(await validatePartialDates(tx, 'leave_request', 'L1', ['2026-12-23', '2026-12-22', '2026-12-23'])).toEqual(['2026-12-22', '2026-12-23']);
  });
  it('rejects every day, dates outside the request, empty lists and non-leave subjects', async () => {
    await expect(validatePartialDates(tx, 'leave_request', 'L1', ['2026-12-22', '2026-12-23', '2026-12-24'])).rejects.toThrow(/full/);
    await expect(validatePartialDates(tx, 'leave_request', 'L1', ['2026-12-28'])).rejects.toThrow(/within the request/);
    await expect(validatePartialDates(tx, 'leave_request', 'L1', [])).rejects.toThrow(/Choose/);
    await expect(validatePartialDates(tx, 'claim', 'C1', ['2026-12-22'])).rejects.toThrow(/only applies/);
  });
});
