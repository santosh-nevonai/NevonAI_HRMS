/* Response shapes of the Payroll endpoints (see src/server/services/payroll). */
import type { PayslipDocument } from '@/lib/payslip';
import type { StatutoryRules, StructureComponent } from '@/server/payroll/rules';
import type { ApprovalProgress } from './me';

export type { StatutoryRules, StructureComponent };

export type RunStatus = 'DRAFT' | 'LOCKED' | 'COMPUTED' | 'REVIEWED' | 'APPROVED' | 'DISBURSED';
export type RunTotals = { employees: number; variances: number; gross: number | null; contributions: number | null; deductions: number | null; net: number | null; employerCost: number | null };
export type PayrollRun = {
  id: string; period: string; payDate: string; status: RunStatus; publishedAt: string | null;
  history: { step: string; at: string; by: string; userId: string }[]; totals: RunTotals | null;
  frozen: { at: string; employees: number; rulesEffectiveFrom: string | null; placeholderRules: boolean } | null;
};
export type Variance = { kind: string; label: string };
export type RegisterLine = {
  employee: { id: string; code: string; name: string; designation: string; department: string };
  workingDays: number; unpaidDays: number; gross: number | null; contributions: number | null; deductions: number | null; net: number | null; employerCost: number | null; variances: Variance[];
};
export type Register = { status: RunStatus; data: RegisterLine[] };
export type LinePreview = { period: string; status: RunStatus; published: boolean; document: PayslipDocument; variances: Variance[] };

export type Structure = { id: string; name: string; grades: string[]; department: string | null; isActive: boolean; components: StructureComponent[]; employees: number };
export type StructurePreview = {
  monthlyCtc: number; earnings: { code: string; name: string; monthly: number; taxable: boolean }[]; employer: { code: string; name: string; monthly: number }[];
  gross: number; esiApplicable: boolean; deductions: { label: string; amount: number; kind?: string }[]; net: number; placeholder: boolean;
};
export type CompensationRow = { id: string; code: string; name: string; grade: string; designation: string; department: string; structure: string | null; annualCtc: number | null; effectiveFrom: string | null };
export type CompensationEntry = { id: string; effectiveFrom: string; annualCtc: number | null; structure: { id: string; name: string }; reason: string; createdBy: string | null; createdAt: string };

export type RulesResponse = { id: string | null; rules: StatutoryRules; effectiveFrom: string | null; versions: { id: string; effectiveFrom: string; note: string; createdBy: string | null; createdAt: string }[] };
export type Filing = { id: string; code: string; name: string; period: string; dueDate: string; amount: number; employees: number; status: 'READY' | 'OVERDUE' | 'FILED'; challanRef: string | null; filedOn: string | null; filedBy: string | null; hasFile: boolean };

export type FinanceApproval = { requestId: string; status: string; steps: ApprovalProgress; canDecide: boolean };
export type FinanceClaim = {
  id: string; reference: string; employee: { id: string; code: string; name: string }; category: string; expenseDate: string; amount: number; note: string;
  status: string; paidInPeriod: string | null; receipt: { id: string; originalName: string } | null; approval: FinanceApproval | null;
};
export type ClaimsResponse = { data: FinanceClaim[]; totals: { inApproval: number; pendingAmount: number; awaitingPayroll: number; paidThisMonth: number } };
export type FinanceLoan = {
  id: string; reference: string; employee: { id: string; code: string; name: string }; type: string; amount: number; tenureMonths: number; emi: number | null;
  instalmentsPaid: number; repaid: number; outstanding: number; status: string; reason: string; requestedOn: string; approval: FinanceApproval | null;
};
export type LoansResponse = { data: FinanceLoan[]; totals: { active: number; outstanding: number; requests: number } };
export type LoanSchedule = { id: string; reference: string; employee: { name: string }; amount: number; emi: number; earlierInstalments: number; instalments: { period: string; amount: number; status: 'RECOVERED' | 'SCHEDULED' }[] };

export type SettlementList = {
  data: { id: string; status: string; lastWorkingDay: string; employee: { id: string; code: string; name: string }; net: number | null; clearances: { done: number; total: number } }[];
  candidates: { id: string; code: string; name: string; lastWorkingDay: string; status: string }[];
};
export type SettlementLine = { label: string; amount: number | null; note?: string };
export type SettlementDetail = {
  id: string; status: 'DRAFT' | 'APPROVED' | 'PAID'; lastWorkingDay: string; createdBy: string | null; approvedBy: string | null; approvedAt: string | null; updatedAt: string;
  employee: { id: string; code: string; name: string; designation: string; department: string; status: string; dateOfJoining: string; exitReason: string | null };
  payable: SettlementLine[]; recoveries: SettlementLine[]; net: number | null; yearsOfService: number; gratuityEligible: boolean; placeholderRules: boolean;
  inputs: Record<string, unknown> | null; canApprove: boolean;
  clearances: { key: string; label: string; done: boolean; note: string; doneBy: string | null; doneAt: string | null; canChange: boolean; blocker: string | null }[];
};
