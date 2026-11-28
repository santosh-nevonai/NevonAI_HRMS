/* Response shapes of the Time & leave endpoints (see src/server/services/time). */

export type InboxItem = {
  id: string; kind: string; kindLabel: string; subjectType: string; subjectId: string; summary: string; status: string; submittedAt: string;
  requester: { id: string; code: string; name: string };
  current: { label: string; approver: string | null; dueAt: string | null; escalated: boolean; hoursLeft: number | null } | null;
  chain: { label: string; status: 'WAITING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED'; approver: string | null; remarks: string | null; decidedAt: string | null }[];
  myDecision: { status: string; remarks: string | null; decidedAt: string | null } | null;
  detail: {
    leaveType?: { code: string; name: string }; from?: string; to?: string; days?: number; reason?: string; workingDates?: string[];
    date?: string; kind?: string; requestedIn?: string | null; requestedOut?: string | null;
    reference?: string; category?: string; amount?: number; expenseDate?: string; note?: string; receiptFileId?: string | null;
    type?: string; tenureMonths?: number; hours?: number;
  };
};
export type Inbox = { data: InboxItem[]; counts: { pending: number; escalated: number } };

export type LeaveCalendar = {
  month: string;
  days: { date: string; weekend: boolean; holiday: string | null }[];
  rows: { employee: { id: string; code: string; name: string; department: string }; leaves: { id: string; type: { code: string; name: string; color: string }; status: string; from: string; to: string; dates: string[] }[] }[];
  overlaps: { date: string; count: number }[];
};

export type ShiftDef = { id: string; code: string; name: string; startTime: string; endTime: string; graceMinutes: number; isActive: boolean; assignmentsFromThisWeek: number };
export type RosterWeek = {
  weekStart: string; days: string[]; published: boolean;
  rows: { employee: { id: string; code: string; name: string; department: string }; days: { date: string; code: string | null; leave: boolean; holiday: string | null }[] }[];
};

export type OvertimeItem = { id: string; date: string; hours: number; reason: string; status: string; approvalRequestId: string | null; paidInPeriod: string | null; shift: { code: string; name: string } | null; submittedAt: string; employee?: { id: string; code: string; name: string } };
export type OvertimeList = { data: OvertimeItem[]; totals: { pending: number; approved: number; paid: number } };

export type TeamDay = {
  date: string; holiday: string | null;
  summary: { total: number; present: number; onLeave: number; absent: number; outsideGeofence: number };
  rows: { employee: { id: string; code: string; name: string; department: string; location: string | null }; status: string; clockIn: string | null; clockOut: string | null; minutes: number; source: string | null; insideGeofence: boolean | null; place: string | null; distanceM: number | null; leave: string | null }[];
};
export type RegularizationReport = { month: string; workingDays: number; rows: { department: string; headcount: number; requests: number; approved: number; rejected: number; pending: number; repeatRequesters: number; attendanceRate: number | null }[] };
export type Alerts = { month: string; monthlyLimit: number; regularizationLimit: { employee: { id: string; code: string; name: string }; count: number; over: boolean }[]; outsideGeofence: { employee: { id: string; code: string; name: string }; count: number }[] };
export type Geofence = { id: string; name: string; latitude: number; longitude: number; radiusM: number; isActive: boolean };
export type LeaveTypeDef = { id: string; code: string; name: string; color: string; annualQuota: number; carryForward: boolean; isActive: boolean };
