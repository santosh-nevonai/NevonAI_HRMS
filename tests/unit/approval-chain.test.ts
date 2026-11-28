import { describe, expect, it } from 'vitest';
import { buildChain, FALLBACK_ROLE, parseLevels } from '@/server/services/approval-chain';
import type { LevelSpec } from '@/server/services/approval-chain';

// Mirrors the seeded leave workflow: manager → department head (4+ days) → HR.
const leave: LevelSpec[] = [
  { type: 'reporting_manager' },
  { type: 'department_head', when: { minDays: 4 } },
  { type: 'role', roleKey: 'HR_EXECUTIVE', label: 'HR' },
];
const arjun = { id: 'arjun', managerId: 'samir', departmentHeadId: 'rahul' };

describe('buildChain', () => {
  it('routes a short leave to the manager, then HR', () => {
    expect(buildChain(leave, arjun, { days: 2 })).toEqual([
      { label: 'Reporting manager', approverEmployeeId: 'samir', approverRoleKey: null },
      { label: 'HR', approverEmployeeId: null, approverRoleKey: 'HR_EXECUTIVE' },
    ]);
  });

  it('adds the department head for leave of 4 or more days', () => {
    expect(buildChain(leave, arjun, { days: 5 }).map(s => s.label)).toEqual(['Reporting manager', 'Department head', 'HR']);
  });

  it('does not ask the same person twice when the manager is also the department head', () => {
    const samir = { id: 'samir', managerId: 'rahul', departmentHeadId: 'rahul' };
    expect(buildChain(leave, samir, { days: 5 }).map(s => s.approverEmployeeId ?? s.approverRoleKey)).toEqual(['rahul', 'HR_EXECUTIVE']);
  });

  it('never routes a request to the requester themself', () => {
    const rahul = { id: 'rahul', managerId: 'kavita', departmentHeadId: 'rahul' };
    expect(buildChain(leave, rahul, { days: 5 }).map(s => s.approverEmployeeId ?? s.approverRoleKey)).toEqual(['kavita', 'HR_EXECUTIVE']);
  });

  it('skips the manager level for someone with no manager (the CEO)', () => {
    const ceo = { id: 'kavita', managerId: null, departmentHeadId: 'kavita' };
    expect(buildChain(leave, ceo, { days: 1 }).map(s => s.approverRoleKey)).toEqual(['HR_EXECUTIVE']);
  });

  it('falls back to HR Admin when no level resolves, so nothing gets stuck', () => {
    const chain = buildChain([{ type: 'reporting_manager' }], { id: 'kavita', managerId: null, departmentHeadId: null });
    expect(chain).toEqual([{ label: 'HR', approverEmployeeId: null, approverRoleKey: FALLBACK_ROLE }]);
  });

  it('applies amount thresholds (finance only above ₹10,000)', () => {
    const expense: LevelSpec[] = [{ type: 'reporting_manager' }, { type: 'role', roleKey: 'PAYROLL_OFFICER', label: 'Finance', when: { minAmount: 10000 } }];
    expect(buildChain(expense, arjun, { amount: 2500 }).map(s => s.label)).toEqual(['Reporting manager']);
    expect(buildChain(expense, arjun, { amount: 18640 }).map(s => s.label)).toEqual(['Reporting manager', 'Finance']);
  });
});

describe('parseLevels', () => {
  it('accepts valid workflow JSON', () => {
    expect(parseLevels(leave)).toHaveLength(3);
  });
  it('rejects empty, unknown or incomplete levels', () => {
    expect(() => parseLevels([])).toThrow();
    expect(() => parseLevels([{ type: 'someone' }])).toThrow(/unknown type/);
    expect(() => parseLevels([{ type: 'role' }])).toThrow(/roleKey/);
  });
});
