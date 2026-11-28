/* Role-based access control types. */

export type Role =
  | 'Super Admin' | 'HR Admin' | 'HR Executive' | 'Department Head' | 'Reporting Manager'
  | 'Finance/Payroll Officer' | 'Employee (ESS)' | 'Recruiter' | 'Auditor';

export type ModuleKey =
  | 'ess' | 'company' | 'employees' | 'time' | 'payroll' | 'performance'
  | 'recruitment' | 'learning' | 'compliance' | 'analytics' | 'engagement' | 'admin';

export type Action = 'view' | 'create' | 'edit' | 'approve' | 'delete';
export type Scope = 'Self' | 'Team' | 'Department' | 'Organization';
export type Grant = { actions: Action[]; scope: Scope };
export type Matrix = Record<Role, Partial<Record<ModuleKey, Grant>>>;
export type SensitiveField = 'salary' | 'bank' | 'statutory';
export type FieldAccess = Record<Role, Record<SensitiveField, boolean>>;
