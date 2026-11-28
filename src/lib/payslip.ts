/**
 * The payslip document: one layout shared by the web view, the PDF and the payroll preview.
 * Built from a stored payslip's lines plus the employee and period details; no server-only code here.
 */
import { COMPANY } from '../constants/company';

type Line = { label: string; amount: number };

/**
 * Stored on `payslips.lines`. Older rows have only `earnings` and `deductions`; the optional fields
 * (full monthly rate, deduction kind, days, employer contributions) are filled in by the Payroll workstream.
 */
export type PayslipLines = {
  earnings: (Line & { full?: number })[];
  deductions: (Line & { kind?: 'contribution' | 'tax' | 'other' })[];
  employerContributions?: Line[];
  days?: { working: number; lop: number };
};

export type PayslipEmployee = {
  name: string; code: string; dateOfJoining: string; department: string; subDepartment: string | null; designation: string;
  pan: string | null; uan: string | null; esiNumber: string | null; location: string | null; paidByBank: boolean;
};

export type PayslipDocument = {
  period: string; periodLabel: string; company: { name: string; addressLines: readonly string[] };
  employee: { name: string; fields: { label: string; value: string; money?: boolean }[] };
  days: { actualPayable: number; working: number; lop: number; payable: number };
  earnings: { label: string; full: number; amount: number }[];
  contributions: Line[]; deductions: Line[]; employerContributions: Line[];
  totals: { earningsFull: number; earnings: number; contributions: number; deductions: number; net: number };
  netInWords: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (lines: { amount: number }[]) => round2(lines.reduce((n, l) => n + l.amount, 0));
const CONTRIBUTION = /provident|\bpf\b|\besi\b|employee state insurance|\blwf\b|labour welfare/i;

/** 1,06,658.67 — Indian digit grouping, always two decimals. */
export const payslipAmount = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "Oct 2026" from "2026-10". */
export const shortPeriod = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Weekdays in the month that aren't holidays. `holidays` are ISO dates. */
export function workingDaysIn(period: string, holidays: Iterable<string> = []) {
  const off = new Set(holidays);
  const [y, m] = period.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let days = 0;
  for (let d = 1; d <= last; d++) {
    const day = new Date(Date.UTC(y, m - 1, d));
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6 && !off.has(day.toISOString().slice(0, 10))) days++;
  }
  return days;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);

/** Whole number in the Indian system: crore, lakh, thousand, hundred. */
function indianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  n %= 100;
  if (n) parts.push(`${parts.length ? 'and ' : ''}${below100(n)}`);
  return parts.join(' ');
}

/** "One Lakh Sixty Two Thousand One Hundred and Thirteen only"; paise are added when present. */
export function amountInWords(amount: number) {
  const paise = Math.round(Math.abs(amount) * 100);
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const words = `${amount < 0 ? 'Minus ' : ''}${indianWords(rupees)}${rest ? ` and ${below100(rest)} Paise` : ''}`;
  return `${words} only`;
}

/** Employer details for the header and PF number; defaults to the built-in placeholders (the web preview has no database). */
export type PayslipCompany = { name: string; addressLines: readonly string[]; pfEstablishment: string | null };
const DEFAULT_COMPANY: PayslipCompany = { name: COMPANY.legalName, addressLines: COMPANY.addressLines, pfEstablishment: COMPANY.pfEstablishment };

export function buildPayslipDocument(input: { period: string; lines: PayslipLines; employee: PayslipEmployee; workingDays: number; net?: number; company?: PayslipCompany }): PayslipDocument {
  const { period, lines, employee: e } = input;
  const working = lines.days?.working ?? input.workingDays;
  const lop = lines.days?.lop ?? 0;
  const payable = Math.max(0, working - lop);
  const earnings = lines.earnings.map(l => ({ label: l.label, full: round2(l.full ?? l.amount), amount: round2(l.amount) }));
  const kindOf = (l: PayslipLines['deductions'][number]) => l.kind ?? (CONTRIBUTION.test(l.label) ? 'contribution' : 'tax');
  const contributions = lines.deductions.filter(l => kindOf(l) === 'contribution').map(l => ({ label: l.label, amount: round2(l.amount) }));
  const deductions = lines.deductions.filter(l => kindOf(l) !== 'contribution').map(l => ({ label: l.label, amount: round2(l.amount) }));
  // Older rows don't store the employer share; the illustrative calculation matches the employee's PF.
  const employerContributions = lines.employerContributions
    ?? contributions.filter(l => /provident|\bpf\b/i.test(l.label)).map(l => ({ label: 'Provident fund (employer)', amount: l.amount }));
  const totals = { earningsFull: sum(earnings.map(l => ({ amount: l.full }))), earnings: sum(earnings), contributions: sum(contributions), deductions: sum(deductions), net: 0 };
  totals.net = input.net ?? round2(totals.earnings - totals.contributions - totals.deductions);
  const digits = e.code.replace(/\D/g, '');
  const company = input.company ?? DEFAULT_COMPANY;
  return {
    period, periodLabel: shortPeriod(period), company: { name: company.name, addressLines: company.addressLines },
    employee: {
      name: e.name,
      fields: [
        { label: 'Employee number', value: e.code },
        { label: 'Date joined', value: new Date(`${e.dateOfJoining}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) },
        { label: 'Department', value: e.department },
        { label: 'Sub department', value: e.subDepartment ?? 'N/A' },
        { label: 'Designation', value: e.designation },
        { label: 'Payment mode', value: e.paidByBank ? 'Bank transfer' : 'Cheque' },
        { label: 'PAN', value: e.pan ?? 'N/A' },
        { label: 'UAN', value: e.uan ?? 'N/A' },
        { label: 'PF number', value: e.uan && digits && company.pfEstablishment ? `${company.pfEstablishment}/${digits.padStart(7, '0')}` : 'N/A' },
        { label: 'ESI number', value: e.esiNumber ?? 'N/A' },
        { label: 'Location', value: e.location ?? 'N/A' },
        { label: 'Monthly salary', value: payslipAmount(totals.earningsFull), money: true },
      ],
    },
    days: { actualPayable: payable, working, lop, payable },
    earnings, contributions, deductions, employerContributions, totals,
    netInWords: amountInWords(totals.net),
  };
}
