import {
  Award, BadgeCheck, BarChart3, BookOpen, Briefcase, Building2, CalendarClock, CalendarDays, CalendarRange,
  ClipboardCheck, ClipboardList, Clock3, FileSearch, FileSignature, FileText, GraduationCap, HandCoins,
  Headset, House, IdCard, Laptop, LineChart, ListChecks, Megaphone, MessagesSquare, Network, PieChart, Receipt,
  Scale, ScrollText, Settings, ShieldCheck, Sparkles, Target, Timer, TrendingUp, UserCheck, UserPlus, UserRound,
  Users, Vote, Wallet, Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ModuleKey } from '@/types/rbac';

export type PageId =
  | 'home' | 'attendance' | 'leaves' | 'pay' | 'profile'
  | 'organizations' | 'holidays'
  | 'employees' | 'departments' | 'designations' | 'org-tree' | 'lifecycle' | 'assets'
  | 'approvals' | 'leave-calendar' | 'roster' | 'overtime' | 'time-reports'
  | 'payroll-run' | 'salary' | 'statutory' | 'claims' | 'loans' | 'settlements'
  | 'goals' | 'feedback' | 'appraisals' | 'pip' | 'promotions'
  | 'requisitions' | 'candidates' | 'interviews' | 'offers'
  | 'training' | 'courses' | 'certifications' | 'effectiveness'
  | 'registers' | 'policies' | 'audit' | 'cases'
  | 'hr-dashboard' | 'payroll-cost' | 'report-builder'
  | 'announcements' | 'surveys' | 'helpdesk'
  | 'roles' | 'workflows' | 'settings';

export type NavPage = { id: PageId; label: string; icon: LucideIcon; module: ModuleKey; description: string };
export type NavGroup = { label: string; icon: LucideIcon; pages: NavPage[] };

const p = (id: PageId, label: string, icon: LucideIcon, module: ModuleKey, description: string): NavPage => ({ id, label, icon, module, description });

export const homePage = p('home', 'Home', House, 'ess', 'Your attendance, leave balance and what’s coming up.');

export const groups: NavGroup[] = [
  { label: 'Me', icon: UserRound, pages: [
    p('attendance', 'Attendance', Clock3, 'ess', 'Geo-tagged web check-in, your attendance log and regularization requests.'),
    p('leaves', 'Leaves', CalendarRange, 'ess', 'See your available balances and track time-off requests through the approval chain.'),
    p('pay', 'Payslips & claims', Receipt, 'ess', 'Download payslips, submit reimbursement claims and track loans.'),
    p('profile', 'My profile', IdCard, 'ess', 'Your personal, contact, bank and statutory details and documents.'),
  ] },
  { label: 'Company', icon: Building2, pages: [
    p('organizations', 'Organizations', Users, 'company', 'Find colleagues and explore teams at NevonAI.'),
    p('holidays', 'Holiday calendar', CalendarDays, 'company', 'Plan ahead with the company holiday schedule.'),
  ] },
  { label: 'Workforce', icon: Users, pages: [
    p('employees', 'Employees', Users, 'employees', 'Employee master database with personal, contact, bank, statutory details and documents.'),
    p('departments', 'Departments', Building2, 'employees', 'Create departments, assign heads and map cost centers.'),
    p('designations', 'Designations', Briefcase, 'employees', 'Posts mapped to department, grade/level and eligibility.'),
    p('org-tree', 'Employee tree', Network, 'employees', 'Organization hierarchy that drives approval routing. Drag a person onto a new manager to reassign.'),
    p('lifecycle', 'Onboarding & exit', UserCheck, 'employees', 'Track onboarding checklists for joiners and offboarding for leavers.'),
    p('assets', 'Assets', Laptop, 'employees', 'Laptops, ID cards and other assets allocated to employees.'),
  ] },
  { label: 'Time & leave', icon: Timer, pages: [
    p('approvals', 'Approvals', ClipboardCheck, 'time', 'Leave and regularization requests routed to you through the employee tree.'),
    p('leave-calendar', 'Leave calendar', CalendarRange, 'time', 'Check team overlaps before approving leave.'),
    p('roster', 'Shifts & roster', CalendarClock, 'time', 'Shift definitions and the weekly roster.'),
    p('overtime', 'Overtime', Timer, 'time', 'Overtime logged against shifts, pending approval and payout.'),
    p('time-reports', 'Attendance reports', FileSearch, 'time', 'Department-wise attendance and regularization reports for HR review.'),
  ] },
  { label: 'Payroll', icon: Wallet, pages: [
    p('payroll-run', 'Payroll run', Wallet, 'payroll', 'Process monthly payroll, review variances and distribute payslips.'),
    p('salary', 'Salary structures', PieChart, 'payroll', 'CTC breakup templates by grade.'),
    p('statutory', 'Statutory compliance', ShieldCheck, 'payroll', 'PF, ESI, TDS, PT and gratuity — computation and filing calendar.'),
    p('claims', 'Reimbursements', Receipt, 'payroll', 'Expense claims routed for manager and finance approval.'),
    p('loans', 'Loans & advances', HandCoins, 'payroll', 'Salary advances and loans with EMI recovery schedules.'),
    p('settlements', 'Full & final', FileSignature, 'payroll', 'Exit settlements: dues, recoveries, leave encashment and gratuity.'),
  ] },
  /* ---------------------------------------------------------------------------
   * Phases 2–3 are hidden for the Phase 1 deployment. To bring a module back,
   * uncomment its group here and restore its route file(s) under
   * src/app/(dashboard)/<page>/page.tsx (each one now returns notFound()).
   * ---------------------------------------------------------------------------
  // Phase 2
  { label: 'Performance', icon: Target, pages: [
    p('goals', 'Goals & OKRs', Target, 'performance', 'KRAs, KPIs and OKRs with check-ins.'),
    p('feedback', 'Feedback & 1:1s', MessagesSquare, 'performance', 'Continuous feedback and one-on-one meeting notes.'),
    p('appraisals', 'Appraisal cycles', ClipboardList, 'performance', '360-degree cycles with self-assessment and manager review.'),
    p('pip', 'Improvement plans', TrendingUp, 'performance', 'Performance improvement plans with milestones and reviews.'),
    p('promotions', 'Ratings & promotions', Award, 'performance', 'Calibrated ratings and promotion recommendations.'),
  ] },
  { label: 'Recruitment', icon: UserPlus, pages: [
    p('requisitions', 'Job requisitions', ClipboardList, 'recruitment', 'Raise and approve hiring requests.'),
    p('candidates', 'Candidates', Users, 'recruitment', 'Applicant tracking — drag candidates between pipeline stages.'),
    p('interviews', 'Interviews', CalendarClock, 'recruitment', 'Schedule interviews and capture structured feedback.'),
    p('offers', 'Offers & pre-boarding', FileSignature, 'recruitment', 'Generate offer letters and collect joining documents.'),
  ] },
  { label: 'Learning', icon: GraduationCap, pages: [
    p('training', 'Training calendar', CalendarDays, 'learning', 'Upcoming sessions and nominations.'),
    p('courses', 'Course library', BookOpen, 'learning', 'Self-paced courses and learning content.'),
    p('certifications', 'Certifications', BadgeCheck, 'learning', 'Certificates held by employees and upcoming expiries.'),
    p('effectiveness', 'Effectiveness', LineChart, 'learning', 'Training feedback and effectiveness reports.'),
  ] },
  // Phase 3
  { label: 'Compliance', icon: Scale, pages: [
    p('registers', 'Statutory registers', ScrollText, 'compliance', 'Statutory registers maintained from HR records.'),
    p('policies', 'Policies', FileText, 'compliance', 'Policy repository and acknowledgment tracking.'),
    p('audit', 'Audit trail', ListChecks, 'compliance', 'Who accessed or changed what, and when.'),
    p('cases', 'Grievances & cases', Scale, 'compliance', 'Grievance and disciplinary case management.'),
  ] },
  { label: 'Analytics', icon: BarChart3, pages: [
    p('hr-dashboard', 'HR dashboard', BarChart3, 'analytics', 'Headcount, attrition and attendance trends.'),
    p('payroll-cost', 'Payroll cost', Wallet, 'analytics', 'Payroll cost by month and department.'),
    p('report-builder', 'Report builder', Sparkles, 'analytics', 'Build a custom report and export it to Excel or PDF.'),
  ] },
  { label: 'Engagement', icon: Megaphone, pages: [
    p('announcements', 'Announcements', Megaphone, 'engagement', 'Company updates and the notice board.'),
    p('surveys', 'Surveys & polls', Vote, 'engagement', 'Pulse surveys and quick polls.'),
    p('helpdesk', 'HR helpdesk', Headset, 'engagement', 'Raise and track HR queries.'),
  ] },
  --------------------------------------------------------------------------- */
  { label: 'Administration', icon: Settings, pages: [
    // Phase 3: role and workflow editing.
    // p('roles', 'Roles & permissions', ShieldCheck, 'admin', 'Module, action, data-scope and field-level access per role.'),
    // p('workflows', 'Approval workflows', Workflow, 'admin', 'Multi-level approval chains and SLA escalation.'),
    // Kept for Phase 1: the company profile used on payslips lives here.
    p('settings', 'Settings', Settings, 'admin', 'Appearance and company profile.'),
  ] },
];

export const allPages: NavPage[] = [homePage, ...groups.flatMap(group => group.pages)];
export const pageById = Object.fromEntries(allPages.map(page => [page.id, page])) as Record<PageId, NavPage>;
export const isPageId = (value: string): value is PageId => value in pageById;

/** URL for a page: Home lives at /dashboard, every other page at /<id>. */
export const pathFor = (id: PageId) => (id === 'home' ? '/dashboard' : `/${id}`);
/** Reverse lookup from a pathname such as /employees. */
export function pageForPath(pathname: string): NavPage | undefined {
  const segment = pathname.split('/').filter(Boolean)[0] ?? '';
  if (segment === 'dashboard') return homePage;
  return isPageId(segment) ? pageById[segment] : undefined;
}
/** Group label shown in breadcrumbs and search results. */
export const groupOf = (id: PageId) => groups.find(group => group.pages.some(page => page.id === id))?.label;
/** Metadata helper for route files. */
export const pageMetadata = (id: PageId) => ({ title: pageById[id].label, description: pageById[id].description });
