import { describe, expect, it } from 'vitest';
import { DEFAULT_STRUCTURES } from '../../src/server/payroll/defaults';
import { annualIncomeTax, computeMonth, computeSettlement, ctcBreakup, PayrollRuleError, professionalTax, serviceYears } from '../../src/server/payroll/engine';
import { DEFAULT_RULES as rules, statutoryRulesSchema, structureComponentsSchema } from '../../src/server/payroll/rules';

const standard = DEFAULT_STRUCTURES[0].components;
const leadership = DEFAULT_STRUCTURES[1].components;
const month = (over: Partial<Parameters<typeof computeMonth>[0]> = {}) => computeMonth({
  period: '2026-11', annualCtc: 1_800_000, components: standard, location: 'Bengaluru', workingDays: 21, calendarDays: 30,
  unpaidDays: 0, overtimeHours: 0, reimbursements: 0, loanEmi: 0, ...over,
}, rules);

describe('rules', () => {
  it('default rules and structures validate', () => {
    expect(statutoryRulesSchema.safeParse(rules).success).toBe(true);
    for (const s of DEFAULT_STRUCTURES) expect(structureComponentsSchema.safeParse(s.components).success).toBe(true);
  });
  it('a structure needs one BASIC and one balancing component', () => {
    expect(structureComponentsSchema.safeParse(standard.filter(c => c.code !== 'SPECIAL')).success).toBe(false);
    expect(structureComponentsSchema.safeParse([...standard, { ...standard[0], code: 'BASIC2' }].map(c => c.code === 'BASIC2' ? { ...c, calc: { kind: 'BALANCE' as const } } : c)).success).toBe(false);
  });
});

describe('ctcBreakup', () => {
  it('splits CTC so gross + employer PF = monthly CTC', () => {
    const b = ctcBreakup(1_800_000, standard, rules);
    expect(b.basic).toBe(60000);
    expect(b.earnings.find(e => e.code === 'HRA')!.monthly).toBe(30000);
    expect(b.employer).toEqual([{ code: 'PF_ER', name: 'Provident fund (employer)', monthly: 1800 }]);
    expect(b.gross + 1800).toBe(150000);
    expect(b.esiApplicable).toBe(false);
  });
  it('includes employer ESI inside CTC for low salaries', () => {
    const b = ctcBreakup(240_000, standard, rules);
    expect(b.esiApplicable).toBe(true);
    const esiEr = b.employer.find(e => e.code === 'ESI_ER')!.monthly;
    expect(Math.abs(b.gross + b.employer[0].monthly + esiEr - 20000)).toBeLessThanOrEqual(1);
  });
  it('fixed components come out of the balance; refuses a CTC too low for them', () => {
    const b = ctcBreakup(3_600_000, leadership, rules);
    expect(b.earnings.find(e => e.code === 'LTA')!.monthly).toBe(5000);
    expect(() => ctcBreakup(50_000, leadership, rules)).toThrow(PayrollRuleError);
  });
});

describe('tax', () => {
  it('no tax up to the rebate limit after standard deduction', () => {
    expect(annualIncomeTax(1_275_000, rules)).toBe(0);
  });
  it('new-regime slabs with cess above the rebate', () => {
    // taxable 17,25,000: 20k + 40k + 60k + 25k(of 20% on 1,25,000) = 1,45,000 → +4% cess = 1,50,800
    expect(annualIncomeTax(1_800_000, rules)).toBe(150800);
  });
  it('professional tax by state, with the February amount', () => {
    expect(professionalTax(30000, 'Bengaluru', '2026-11', rules)).toEqual({ state: 'Karnataka', amount: 200 });
    expect(professionalTax(20000, 'Bengaluru', '2026-11', rules).amount).toBe(0);
    expect(professionalTax(30000, 'Pune', '2027-02', rules).amount).toBe(300);
    expect(professionalTax(30000, 'Delhi', '2026-11', rules).amount).toBe(0);
    expect(professionalTax(30000, 'Atlantis', '2026-11', rules)).toEqual({ state: null, amount: 0 });
  });
});

describe('computeMonth', () => {
  it('reconciles: gross - contributions - deductions = net', () => {
    const m = month();
    expect(m.gross).toBe(148200);
    expect(m.components.pfEmployee).toBe(1800);
    expect(m.components.pt).toBe(200);
    expect(m.net).toBe(Math.round((m.gross - m.contributions - m.deductions) * 100) / 100);
    expect(m.lines.days).toEqual({ working: 21, lop: 0 });
  });
  it('loss of pay prorates every component by the working-day divisor', () => {
    const full = month();
    const lop = month({ unpaidDays: 3 });
    expect(lop.payableDays).toBe(18);
    expect(lop.lines.earnings[0].amount).toBe(Math.round(60000 * 18 / 21));
    expect(lop.lines.earnings[0].full).toBe(60000);
    expect(lop.gross).toBeLessThan(full.gross);
  });
  it('adds overtime, reimbursements and loan EMI', () => {
    const m = month({ overtimeHours: 4, reimbursements: 2450.5, loanEmi: 5000 });
    expect(m.components.overtime).toBe(Math.round((60000 / (26 * 8)) * 4 * 2));
    expect(m.lines.earnings.find(e => e.label === 'Reimbursements')!.amount).toBe(2450.5);
    expect(m.lines.deductions.find(d => d.kind === 'other')!.amount).toBe(5000);
    expect(m.net).toBe(Math.round((m.gross - m.contributions - m.deductions) * 100) / 100);
  });
  it('unpaid days cannot exceed the divisor', () => {
    const m = month({ unpaidDays: 40 });
    expect(m.payableDays).toBe(0);
    expect(m.lines.earnings.every(e => e.amount === 0)).toBe(true);
  });
});

describe('settlement', () => {
  it('counts service years, rounding six months or more up', () => {
    expect(serviceYears('2019-04-01', '2024-10-15').rounded).toBe(6);
    expect(serviceYears('2019-04-01', '2024-09-15').rounded).toBe(5);
    expect(serviceYears('2022-07-11', '2026-12-31').exact).toBeCloseTo(4.42, 1);
  });
  it('pays gratuity only after the minimum service, and recovers loans', () => {
    const base = { annualCtc: 1_200_000, components: standard, rules, finalMonthDaysPaid: 23, finalMonthDivisor: 23, leaveBalance: 12, loanOutstanding: 10000 };
    const short = computeSettlement({ ...base, dateOfJoining: '2023-01-09', lastWorkingDay: '2026-12-31' });
    expect(short.gratuityEligible).toBe(false);
    expect(short.payable.map(l => l.label)).toEqual(['Salary for the final month', 'Leave encashment']);
    expect(short.recoveries[0]).toEqual({ label: 'Outstanding loans and advances', amount: 10000 });
    const long = computeSettlement({ ...base, dateOfJoining: '2019-04-01', lastWorkingDay: '2026-12-31' });
    expect(long.gratuityEligible).toBe(true);
    expect(long.payable.find(l => l.label === 'Gratuity')!.amount).toBe(Math.round(40000 * 15 * 8 / 26));
    expect(long.net).toBe(Math.round((long.payable.reduce((n, l) => n + l.amount, 0) - long.recoveries.reduce((n, l) => n + l.amount, 0)) * 100) / 100);
  });
});
