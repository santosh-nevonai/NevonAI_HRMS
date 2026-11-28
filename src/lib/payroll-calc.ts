/**
 * Illustrative monthly gross-to-net (not statutory advice). Shared by the seed and the payroll views;
 * the Payroll workstream replaces it with configurable salary structures and statutory rules.
 */
import type { PayslipLines } from './payslip';
export type { PayslipLines };

export function computePayslip(annualCtc: number, variance = 0) {
  const monthly = Math.round(annualCtc / 12);
  const basic = Math.round(monthly * 0.4);
  const hra = Math.round(basic * 0.5);
  const employerPf = Math.min(Math.round(basic * 0.12), 1800);
  const special = monthly - basic - hra - employerPf + variance;
  const gross = basic + hra + special;
  const pt = 200;
  const tds = Math.max(0, Math.round((gross - 50000) * 0.18));
  const lines: PayslipLines = {
    earnings: [{ label: 'Basic', amount: basic }, { label: 'House rent allowance', amount: hra }, { label: 'Special allowance', amount: special }],
    deductions: [{ label: 'Provident fund (employee)', amount: employerPf }, { label: 'Professional tax', amount: pt }, { label: 'Income tax (TDS)', amount: tds }],
  };
  const deductions = employerPf + pt + tds;
  return { gross, deductions, net: gross - deductions, lines };
}
