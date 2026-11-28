/* Domain types shared by features, constants and stores. */

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | '';

export type AvatarColor = 'navy' | 'pink' | 'blue' | 'mint' | 'violet' | 'amber';

export type Employee = {
  id: string; name: string; initials: string; color: AvatarColor;
  dept: string; subDept: string; post: string; grade: string; managerId: string | null;
  location: string; joined: string; status: 'Active' | 'Probation' | 'Notice period';
  email: string; phone: string; ctc: number; bank: string; pan: string; uan: string;
};

export type Lifecycle = { id: string; name: string; post: string; date: string; kind: 'Onboarding' | 'Offboarding'; tasks: { label: string; owner: string; done: boolean }[] };

export type ChainStep = { level: string; approver: string; status: 'Approved' | 'Pending' | 'Waiting' | 'Rejected' | 'Escalated' };

export type ApprovalRequest = {
  id: string; kind: 'Leave' | 'Regularization' | 'Expense'; employeeId: string; summary: string; detail: string;
  submitted: string; days?: number; dates?: string[]; slaHours: number; chain: ChainStep[]; status: 'Pending' | 'Approved' | 'Rejected' | 'Partially approved';
};

export type Claim = { id: string; employeeId: string; category: string; date: string; amount: number; note: string; status: 'Submitted' | 'Manager approved' | 'Approved' | 'Rejected' | 'Paid' };

export type Candidate = { id: string; name: string; role: string; source: string; exp: string; rating: number; stage: Stage; color: AvatarColor };

export type AuditEntry = { at: string; actor: string; role: string; action: string; target: string; detail: string };

export type Ticket = { id: string; subject: string; category: string; raisedBy: string; opened: string; priority: 'Low' | 'Medium' | 'High'; status: 'Open' | 'In progress' | 'Waiting on you' | 'Resolved'; assignee: string };

export type Stage = 'Applied' | 'Screening' | 'Interview' | 'Final round' | 'Offer' | 'Hired';

export type LeaveRequest = { id: string; type: string; from: string; to: string; days: number; reason: string; status: 'Pending' | 'Approved' };
