/* Response shapes of the /api/me/* endpoints (see src/server/services/me). */
import type { PayslipDocument } from '@/lib/payslip';

export type ApprovalProgress = { label: string; status: 'WAITING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED'; approver: string | null }[];
export type RequestStatus = 'PENDING' | 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'CANCELLED';

export type AttendanceEntry = {
  id: string; date: string; clockIn: string; clockOut: string | null; clockInLocal: string; clockOutLocal: string | null;
  minutes: number; open: boolean; missedPunch: boolean; source: string; insideGeofence: boolean | null; place: string | null; distanceM: number | null;
};
export type LastWeek = { from: string; to: string; days: { date: string; minutes: number }[]; averageMinutes: number };
export type AttendanceLog = { today: { date: string; clockedIn: boolean; current: AttendanceEntry | null }; lastWeek: LastWeek; records: AttendanceEntry[]; range: { from: string; to: string } };

export type LeaveBalance = { leaveTypeId: string; code: string; name: string; color: string; credited: number; taken: number; pending: number; available: number };
export type LeaveRequestItem = { id: string; type: { code: string; name: string; color: string }; from: string; to: string; days: number; reason: string; status: RequestStatus; submittedAt: string; approval: ApprovalProgress };

export type RegularizationItem = { id: string; date: string; kind: string; kindLabel: string; requestedIn: string | null; requestedOut: string | null; reason: string; status: RequestStatus; approval: ApprovalProgress };
export type RegularizationList = { data: RegularizationItem[]; monthlyLimit: number; usedThisMonth: number };

export type Dashboard = {
  today: string;
  attendance: { clockedIn: boolean; current: AttendanceEntry | null; lastWeek: LastWeek };
  leave: { balances: LeaveBalance[]; totalAvailable: number };
  nextHoliday: { date: string; name: string } | null;
  birthdays: { id: string; name: string; department: string; date: string; today: boolean }[];
  pendingApprovals: number;
};

export type PayslipSummary = { id: string; period: string; label: string; payDate: string; gross: number; deductions: number; net: number };
export type PayslipDetail = PayslipSummary & { document: PayslipDocument };
export type ClaimItem = { id: string; reference: string; category: string; expenseDate: string; amount: number; note: string; status: string; receiptFileId: string | null; approval: ApprovalProgress };
export type LoanItem = { id: string; reference: string; type: string; amount: number; tenureMonths: number; emi: number | null; instalmentsPaid: number; status: string; reason: string };
export type TaxDocument = { id: string; title: string; fileId: string | null; createdAt: string };

export type MyProfile = {
  id: string; code: string; firstName: string; lastName: string; workEmail: string; phone: string | null; location: string | null;
  department: string; designation: string; grade: string; status: string; dateOfJoining: string; dateOfBirth: string | null; showBirthday: boolean;
  manager: { code: string; name: string } | null; annualCtc: number | null; bankAccount: string | null; bankIfsc: string | null;
  pan: string | null; uan: string | null; esiNumber: string | null;
  pendingChanges: { id: string; changes: Record<string, { from: string | null; to: string }>; submittedAt: string }[];
};
export type MyDocument = { id: string; title: string; category: string; status: 'PENDING' | 'VERIFIED' | 'REJECTED'; fileId: string | null; file: { originalName: string; sizeBytes: number; mimeType: string } | null; uploadedAt: string };
