import type { Action, FieldAccess, Grant, Matrix, ModuleKey, Role, Scope, SensitiveField } from '@/types/rbac';

export const actions: Action[] = ['view', 'create', 'edit', 'approve', 'delete'];
export const scopes: Scope[] = ['Self', 'Team', 'Department', 'Organization'];

export const roles: { role: Role; summary: string }[] = [
  { role: 'Super Admin', summary: 'Full system access, role/permission configuration, system settings' },
  { role: 'HR Admin', summary: 'Full access to employee data, payroll, compliance and reports (org-wide)' },
  { role: 'HR Executive', summary: 'Operational access — onboarding, attendance, leave approvals (assigned scope)' },
  { role: 'Department Head', summary: 'Department employee tree, escalated approvals, department-wise reports' },
  { role: 'Reporting Manager', summary: 'Approve direct reports’ leave and regularization; no payroll/compliance' },
  { role: 'Finance/Payroll Officer', summary: 'Payroll processing, statutory filings and reimbursement approvals only' },
  { role: 'Employee (ESS)', summary: 'Own profile, apply leave, view own payslips, submit claims' },
  { role: 'Recruiter', summary: 'ATS module and candidate data only' },
  { role: 'Auditor', summary: 'View-only access to compliance and audit logs' },
];

export const modules: { key: ModuleKey; label: string; locked?: boolean }[] = [
  { key: 'ess', label: 'Self-service', locked: true },
  { key: 'company', label: 'Company', locked: true },
  { key: 'employees', label: 'Employee management' },
  { key: 'time', label: 'Attendance & leave' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'performance', label: 'Performance' },
  { key: 'recruitment', label: 'Recruitment' },
  { key: 'learning', label: 'Learning & development' },
  { key: 'compliance', label: 'Compliance' },
  { key: 'analytics', label: 'Analytics & reports' },
  { key: 'engagement', label: 'Communication' },
  { key: 'admin', label: 'Administration' },
];

const all: Action[] = ['view', 'create', 'edit', 'approve', 'delete'];
const g = (scope: Scope, ...list: Action[]): Grant => ({ actions: list.length ? list : all, scope });
const base = { ess: g('Self', 'view', 'create', 'edit'), company: g('Organization', 'view'), engagement: g('Organization', 'view', 'create') };

export const defaultMatrix: Matrix = {
  'Super Admin': Object.fromEntries(modules.map(m => [m.key, g('Organization')])) as Matrix['Super Admin'],
  'HR Admin': {
    ...base, employees: g('Organization'), time: g('Organization'), payroll: g('Organization', 'view', 'create', 'edit', 'approve'),
    performance: g('Organization'), recruitment: g('Organization'), learning: g('Organization'), compliance: g('Organization'),
    analytics: g('Organization', 'view', 'create'), engagement: g('Organization'),
  },
  'HR Executive': {
    ...base, employees: g('Department', 'view', 'create', 'edit'), time: g('Department', 'view', 'create', 'edit', 'approve'),
    recruitment: g('Organization', 'view', 'create', 'edit'), learning: g('Organization', 'view', 'create', 'edit'),
    engagement: g('Organization', 'view', 'create', 'edit'),
  },
  'Department Head': {
    ...base, employees: g('Department', 'view'), time: g('Department', 'view', 'approve', 'edit'),
    performance: g('Department', 'view', 'create', 'edit', 'approve'), learning: g('Department', 'view', 'create'),
    analytics: g('Department', 'view'),
  },
  'Reporting Manager': {
    ...base, employees: g('Team', 'view'), time: g('Team', 'view', 'approve'),
    performance: g('Team', 'view', 'create', 'edit', 'approve'), learning: g('Team', 'view', 'create'),
  },
  'Finance/Payroll Officer': {
    ...base, payroll: g('Organization', 'view', 'create', 'edit', 'approve'), analytics: g('Organization', 'view'),
  },
  'Employee (ESS)': { ...base, learning: g('Self', 'view') },
  Recruiter: { ...base, recruitment: g('Organization', 'view', 'create', 'edit', 'approve') },
  Auditor: { ...base, compliance: g('Organization', 'view') },
};

export const defaultFieldAccess: FieldAccess = Object.fromEntries(roles.map(({ role }) => {
  const pay = role === 'Super Admin' || role === 'HR Admin' || role === 'Finance/Payroll Officer';
  return [role, { salary: pay, bank: pay, statutory: pay || role === 'Auditor' }];
})) as FieldAccess;

export const fieldLabels: Record<SensitiveField, string> = {
  salary: 'Salary & CTC', bank: 'Bank account details', statutory: 'PAN, UAN & ESI numbers',
};
