import { describe, expect, it } from 'vitest';
import { amountInWords, buildPayslipDocument, payslipAmount, workingDaysIn } from '../../src/lib/payslip';
import { computePayslip } from '../../src/lib/payroll-calc';

describe('amountInWords', () => {
  it('uses the Indian system', () => {
    expect(amountInWords(162113)).toBe('One Lakh Sixty Two Thousand One Hundred and Thirteen only');
    expect(amountInWords(12345678)).toBe('One Crore Twenty Three Lakh Forty Five Thousand Six Hundred and Seventy Eight only');
    expect(amountInWords(100000)).toBe('One Lakh only');
    expect(amountInWords(0)).toBe('Zero only');
  });
  it('adds paise', () => {
    expect(amountInWords(1500.5)).toBe('One Thousand Five Hundred and Fifty Paise only');
    expect(amountInWords(99.07)).toBe('Ninety Nine and Seven Paise only');
  });
});

describe('payslip document', () => {
  it('formats with Indian grouping and two decimals', () => {
    expect(payslipAmount(106658.666)).toBe('1,06,658.67');
    expect(payslipAmount(200)).toBe('200.00');
  });
  it('counts weekdays less holidays', () => {
    expect(workingDaysIn('2026-11')).toBe(21);
    expect(workingDaysIn('2026-11', ['2026-11-09', '2026-11-14'])).toBe(20); // the 14th is a Saturday
    expect(workingDaysIn('2026-02')).toBe(20);
  });
  it('splits contributions from taxes and keeps A - B - C equal to net', () => {
    const slip = computePayslip(2_600_000);
    const doc = buildPayslipDocument({
      period: '2026-10', lines: slip.lines, net: slip.net, workingDays: 21,
      employee: { name: 'Arjun Mehta', code: 'NV-014', dateOfJoining: '2022-07-11', department: 'Engineering', subDepartment: 'Platform', designation: 'Senior Developer', pan: null, uan: '100200300400', esiNumber: null, location: 'Bengaluru', paidByBank: true },
    });
    expect(doc.periodLabel).toBe('Oct 2026');
    expect(doc.contributions.map(c => c.label)).toEqual(['Provident fund (employee)']);
    expect(doc.deductions.map(c => c.label)).toEqual(['Professional tax', 'Income tax (TDS)']);
    expect(doc.employerContributions).toEqual([{ label: 'Provident fund (employer)', amount: 1800 }]);
    expect(doc.totals.earnings).toBe(slip.gross);
    expect(Math.round((doc.totals.earnings - doc.totals.contributions - doc.totals.deductions) * 100) / 100).toBe(doc.totals.net);
    expect(doc.days).toEqual({ actualPayable: 21, working: 21, lop: 0, payable: 21 });
    const field = (l: string) => doc.employee.fields.find(f => f.label === l)?.value;
    expect(field('Date joined')).toBe('11 Jul 2022');
    expect(field('PAN')).toBe('N/A');
    expect(field('PF number')).toMatch(/\/0000014$/);
    expect(field('Payment mode')).toBe('Bank transfer');
  });
});
