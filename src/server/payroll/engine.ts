/**
 * Payroll calculation: CTC breakup, monthly gross-to-net and full & final settlement.
 * Pure functions over the configured rules (./rules); the services feed them frozen inputs.
 */
import type { PayslipLines } from '../../lib/payslip';
import type { StatutoryRules, StructureComponent } from './rules';

const r2 = (n: number) => Math.round(n * 100) / 100;
const r0 = (n: number) => Math.round(n);

export class PayrollRuleError extends Error {}

/* ───────── CTC breakup ───────── */

export type Breakup = {
  monthlyCtc: number;
  earnings: { code: string; name: string; monthly: number; taxable: boolean }[];
  employer: { code: 'PF_ER' | 'ESI_ER'; name: string; monthly: number }[];
  gross: number; basic: number; esiApplicable: boolean;
};

/** Employer PF on a basic amount. */
export function employerPf(basic: number, rules: StatutoryRules) {
  const base = rules.pf.capAtCeiling ? Math.min(basic, rules.pf.wageCeiling) : basic;
  return r0(base * rules.pf.employerRate);
}

/**
 * Splits an annual CTC into monthly components. CTC = gross earnings + employer PF (+ employer ESI when the
 * gross is within the ESI ceiling); the BALANCE component absorbs whatever is left.
 */
export function ctcBreakup(annualCtc: number, components: StructureComponent[], rules: StatutoryRules): Breakup {
  if (!(annualCtc > 0)) throw new PayrollRuleError('CTC must be more than zero.');
  const monthlyCtc = r2(annualCtc / 12);
  const basicComp = components.find(c => c.code === 'BASIC');
  if (!basicComp) throw new PayrollRuleError('The structure has no BASIC component.');
  const amount = (c: StructureComponent, basic: number) => {
    switch (c.calc.kind) {
      case 'PERCENT_OF_CTC': return r0((monthlyCtc * c.calc.percent) / 100);
      case 'PERCENT_OF_BASIC': return r0((basic * c.calc.percent) / 100);
      case 'FIXED_ANNUAL': return r0(c.calc.amount / 12);
      case 'BALANCE': return 0;
    }
  };
  const basic = amount(basicComp, 0);
  const fixed = components.filter(c => c.calc.kind !== 'BALANCE').map(c => ({ c, monthly: c === basicComp ? basic : amount(c, basic) }));
  const pfEr = employerPf(basic, rules);
  // Gross if ESI doesn't apply; if that gross is within the ceiling, employer ESI also comes out of CTC.
  let gross = monthlyCtc - pfEr;
  const withEsi = r2((monthlyCtc - pfEr) / (1 + rules.esi.employerRate));
  const esiApplicable = withEsi <= rules.esi.grossCeiling;
  if (esiApplicable) gross = withEsi;
  gross = r0(gross);
  const balance = gross - fixed.reduce((n, f) => n + f.monthly, 0);
  const balancing = components.find(c => c.calc.kind === 'BALANCE')!;
  if (balance < 0) throw new PayrollRuleError(`The CTC is too low for this structure: ${balancing.name} would be negative.`);
  const earnings = components.map(c => ({ code: c.code, name: c.name, taxable: c.taxable, monthly: c.calc.kind === 'BALANCE' ? balance : fixed.find(f => f.c === c)!.monthly }));
  const employer: Breakup['employer'] = [{ code: 'PF_ER', name: 'Provident fund (employer)', monthly: pfEr }];
  if (esiApplicable) employer.push({ code: 'ESI_ER', name: 'ESI (employer)', monthly: r0(gross * rules.esi.employerRate) });
  return { monthlyCtc, earnings, employer, gross, basic, esiApplicable };
}

/* ───────── Tax and professional tax ───────── */

/** Annual income tax (new regime) on annual taxable income after the standard deduction, with rebate and cess. */
export function annualIncomeTax(annualIncome: number, rules: StatutoryRules) {
  const taxable = Math.max(0, annualIncome - rules.tds.standardDeduction);
  if (taxable <= rules.tds.rebateUpTo) return 0;
  let tax = 0;
  let lower = 0;
  for (const slab of rules.tds.slabs) {
    const upper = slab.upTo ?? Infinity;
    if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * slab.rate;
    lower = upper;
    if (taxable <= upper) break;
  }
  return r0(tax * (1 + rules.tds.cessRate));
}

export function professionalTax(gross: number, location: string | null, period: string, rules: StatutoryRules) {
  const state = location ? rules.pt.locationState[location] : undefined;
  const table = state ? rules.pt.states[state] : undefined;
  if (!table) return { state: state ?? null, amount: 0 };
  const slab = [...table.slabs].sort((a, b) => b.minGross - a.minGross).find(s => gross >= s.minGross);
  let amount = slab?.amount ?? 0;
  if (amount > 0 && period.endsWith('-02') && table.februaryAmount !== undefined) amount = table.februaryAmount;
  return { state: state ?? null, amount };
}

/* ───────── Monthly gross-to-net ───────── */

export type MonthInput = {
  period: string; annualCtc: number; components: StructureComponent[]; location: string | null;
  /** Working days in the month (weekdays less holidays) and unpaid days: loss of pay plus days outside employment. */
  workingDays: number; calendarDays: number; unpaidDays: number;
  overtimeHours: number; reimbursements: number; loanEmi: number;
};

export type MonthResult = {
  lines: Required<Pick<PayslipLines, 'days' | 'employerContributions'>> & PayslipLines;
  gross: number; contributions: number; deductions: number; net: number; employerCost: number;
  payableDays: number; ptState: string | null; components: { pfEmployee: number; pfEmployer: number; esiEmployee: number; esiEmployer: number; pt: number; tds: number; overtime: number };
};

export function computeMonth(input: MonthInput, rules: StatutoryRules): MonthResult {
  const b = ctcBreakup(input.annualCtc, input.components, rules);
  const divisor = rules.lop.divisor === 'WORKING_DAYS' ? input.workingDays : rules.lop.divisor === 'CALENDAR_DAYS' ? input.calendarDays : 30;
  const unpaid = Math.min(Math.max(0, input.unpaidDays), divisor);
  const factor = divisor > 0 ? (divisor - unpaid) / divisor : 0;
  const earned = b.earnings.map(e => ({ ...e, earned: r0(e.monthly * factor) }));
  const basicEarned = earned.find(e => e.code === 'BASIC')!.earned;
  const overtime = input.overtimeHours > 0 ? r0((b.basic / (rules.overtime.daysPerMonth * rules.overtime.hoursPerDay)) * input.overtimeHours * rules.overtime.multiplier) : 0;
  const salaryGross = earned.reduce((n, e) => n + e.earned, 0) + overtime;
  const reimbursements = r2(input.reimbursements);

  const pfBase = rules.pf.capAtCeiling ? Math.min(basicEarned, rules.pf.wageCeiling) : basicEarned;
  const pfEmployee = r0(pfBase * rules.pf.employeeRate);
  const pfEmployer = r0(pfBase * rules.pf.employerRate);
  const esiEmployee = b.esiApplicable ? Math.ceil(salaryGross * rules.esi.employeeRate) : 0;
  const esiEmployer = b.esiApplicable ? Math.ceil(salaryGross * rules.esi.employerRate) : 0;
  const pt = professionalTax(salaryGross, input.location, input.period, rules);
  // Projection: this month's taxable pay, annualised. A full TDS engine (declarations, YTD) replaces this with the client's rules.
  const taxableMonth = earned.filter(e => e.taxable).reduce((n, e) => n + e.earned, 0) + overtime;
  const tds = r0(annualIncomeTax(taxableMonth * 12, rules) / 12);
  const loan = r2(input.loanEmi);

  const earnings: PayslipLines['earnings'] = earned.map(e => ({ label: e.name, full: e.monthly, amount: e.earned }));
  if (overtime) earnings.push({ label: `Overtime (${input.overtimeHours} h)`, full: overtime, amount: overtime });
  if (reimbursements) earnings.push({ label: 'Reimbursements', full: reimbursements, amount: reimbursements });
  const deductions: PayslipLines['deductions'] = [{ label: 'Provident fund (employee)', amount: pfEmployee, kind: 'contribution' }];
  if (b.esiApplicable) deductions.push({ label: 'ESI (employee)', amount: esiEmployee, kind: 'contribution' });
  deductions.push({ label: 'Professional tax', amount: pt.amount, kind: 'tax' }, { label: 'Income tax (TDS)', amount: tds, kind: 'tax' });
  if (loan) deductions.push({ label: 'Loan / advance EMI', amount: loan, kind: 'other' });
  const employerContributions = [{ label: 'Provident fund (employer)', amount: pfEmployer }, ...(b.esiApplicable ? [{ label: 'ESI (employer)', amount: esiEmployer }] : [])];

  const gross = r2(salaryGross + reimbursements);
  const contributions = r2(pfEmployee + esiEmployee);
  const otherDeductions = r2(pt.amount + tds + loan);
  const net = r2(gross - contributions - otherDeductions);
  return {
    lines: { earnings, deductions, employerContributions, days: { working: input.workingDays, lop: unpaid } },
    gross, contributions, deductions: otherDeductions, net, employerCost: r2(gross + pfEmployer + esiEmployer), payableDays: divisor - unpaid, ptState: pt.state,
    components: { pfEmployee, pfEmployer, esiEmployee, esiEmployer, pt: pt.amount, tds, overtime },
  };
}

/* ───────── Full & final ───────── */

export type SettlementInput = {
  annualCtc: number; components: StructureComponent[]; rules: StatutoryRules;
  dateOfJoining: string; lastWorkingDay: string;
  /** Days paid in the final month and that month's day divisor. */
  finalMonthDaysPaid: number; finalMonthDivisor: number;
  leaveBalance: number; loanOutstanding: number;
};
export type SettlementLine = { label: string; amount: number; note?: string };
export type SettlementResult = { payable: SettlementLine[]; recoveries: SettlementLine[]; net: number; yearsOfService: number; gratuityEligible: boolean };

/** Completed years of service; a final part year of six months or more counts as a full year (gratuity practice). */
export function serviceYears(from: string, to: string) {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) months -= 1;
  return { exact: Math.max(0, months) / 12, rounded: Math.floor(months / 12) + (months % 12 >= 6 ? 1 : 0) };
}

export function computeSettlement(input: SettlementInput): SettlementResult {
  const { rules } = input;
  const b = ctcBreakup(input.annualCtc, input.components, rules);
  const dayFactor = input.finalMonthDivisor > 0 ? input.finalMonthDaysPaid / input.finalMonthDivisor : 0;
  const payable: SettlementLine[] = [{ label: 'Salary for the final month', amount: r0(b.gross * dayFactor), note: `${input.finalMonthDaysPaid} of ${input.finalMonthDivisor} days` }];
  const encashDays = Math.min(Math.max(0, input.leaveBalance), rules.leaveEncashment.maxDays);
  if (encashDays > 0) payable.push({ label: 'Leave encashment', amount: r0((b.basic / rules.leaveEncashment.divisor) * encashDays), note: `${encashDays} days of ${rules.leaveEncashment.leaveCode}` });
  const years = serviceYears(input.dateOfJoining, input.lastWorkingDay);
  const gratuityEligible = years.exact >= rules.gratuity.minYears;
  if (gratuityEligible) {
    payable.push({ label: 'Gratuity', amount: Math.min(rules.gratuity.cap, r0((b.basic * rules.gratuity.daysPerYear * years.rounded) / rules.gratuity.divisor)), note: `${years.rounded} years of service` });
  }
  const recoveries: SettlementLine[] = [];
  if (input.loanOutstanding > 0) recoveries.push({ label: 'Outstanding loans and advances', amount: r2(input.loanOutstanding) });
  const finalPf = r0((rules.pf.capAtCeiling ? Math.min(b.basic * dayFactor, rules.pf.wageCeiling) : b.basic * dayFactor) * rules.pf.employeeRate);
  if (finalPf) recoveries.push({ label: 'Provident fund (employee), final month', amount: finalPf });
  const net = r2(payable.reduce((n, l) => n + l.amount, 0) - recoveries.reduce((n, l) => n + l.amount, 0));
  return { payable, recoveries, net, yearsOfService: r2(years.exact), gratuityEligible };
}
