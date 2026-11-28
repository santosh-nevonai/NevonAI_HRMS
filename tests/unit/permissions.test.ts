import { describe, expect, it } from 'vitest';
import { defaultFieldAccess, defaultMatrix } from '@/constants/rbac';
import { can, maskFields, scopeOf } from '@/server/auth/permissions';

const as = (role: keyof typeof defaultMatrix) => ({ permissions: defaultMatrix[role] });

describe('default permission matrix (SOW §3)', () => {
  it('gives Super Admin everything, org-wide', () => {
    expect(can(as('Super Admin'), 'admin', 'edit')).toBe(true);
    expect(scopeOf(as('Super Admin'), 'employees')).toBe('Organization');
  });
  it('keeps Reporting Managers out of payroll and compliance, scoped to their team', () => {
    expect(can(as('Reporting Manager'), 'payroll', 'view')).toBe(false);
    expect(can(as('Reporting Manager'), 'compliance', 'view')).toBe(false);
    expect(can(as('Reporting Manager'), 'time', 'approve')).toBe(true);
    expect(scopeOf(as('Reporting Manager'), 'employees')).toBe('Team');
  });
  it('limits Recruiters to the ATS (plus self-service)', () => {
    expect(can(as('Recruiter'), 'recruitment', 'edit')).toBe(true);
    expect(can(as('Recruiter'), 'employees', 'view')).toBe(false);
  });
  it('makes Auditors read-only on compliance', () => {
    expect(can(as('Auditor'), 'compliance', 'view')).toBe(true);
    expect(can(as('Auditor'), 'compliance', 'edit')).toBe(false);
  });
  it('lets every role use self-service and see company pages', () => {
    for (const role of Object.keys(defaultMatrix) as (keyof typeof defaultMatrix)[]) {
      expect(can(as(role), 'ess', 'view')).toBe(true);
      expect(can(as(role), 'company', 'view')).toBe(true);
    }
  });
});

describe('maskFields', () => {
  const record = { name: 'Arjun Mehta', annualCtc: '2600000.00', bankAccount: '5010000123412', bankIfsc: 'HDFC0001234', pan: 'ABCPA1097K', uan: '100812345678' };

  it('hides salary, bank and statutory fields from roles without field access', () => {
    const masked = maskFields(record, defaultFieldAccess['Department Head']);
    expect(masked).toMatchObject({ name: 'Arjun Mehta', annualCtc: null, bankAccount: null, bankIfsc: null, pan: null, uan: null });
    expect(masked.restrictedFields).toEqual(['salary', 'bank', 'statutory']);
  });
  it('shows everything to payroll', () => {
    const masked = maskFields(record, defaultFieldAccess['Finance/Payroll Officer']);
    expect(masked.annualCtc).toBe('2600000.00');
    expect(masked.restrictedFields).toEqual([]);
  });
  it('lets Auditors see statutory IDs but not pay or bank details', () => {
    const masked = maskFields(record, defaultFieldAccess.Auditor);
    expect(masked).toMatchObject({ pan: 'ABCPA1097K', annualCtc: null, bankAccount: null });
  });
  it('always shows people their own record', () => {
    expect(maskFields(record, defaultFieldAccess['Employee (ESS)'], true).annualCtc).toBe('2600000.00');
  });
  it('only reports groups that were actually present', () => {
    expect(maskFields({ name: 'x', pan: 'P' }, defaultFieldAccess['Employee (ESS)']).restrictedFields).toEqual(['statutory']);
  });
});
