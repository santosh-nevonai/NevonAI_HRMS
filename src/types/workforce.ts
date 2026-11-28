/* Response shapes of the Workforce endpoints (see src/server/services/workforce). */
import type { SensitiveField } from './rbac';

export type EmploymentStatus = 'ACTIVE' | 'PROBATION' | 'NOTICE_PERIOD' | 'EXITED';

export type EmployeeRecord = {
  id: string; code: string; firstName: string; lastName: string; name: string; workEmail: string; phone: string | null; location: string | null; status: EmploymentStatus;
  dateOfJoining: string; dateOfBirth: string | null; probationEndsOn: string | null; exitDate: string | null; exitReason: string | null;
  department: { id: string; name: string; parent: string | null; rootId: string }; designation: { id: string; title: string; grade: string };
  manager: { id: string; code: string; name: string } | null; directReports: number; login: { email: string; status: string; role: string } | null;
  annualCtc: number | null; bankAccount: string | null; bankIfsc: string | null; pan: string | null; uan: string | null; esiNumber: string | null;
  restrictedFields: SensitiveField[];
};
export type EmployeeList = { data: EmployeeRecord[]; total: number; page: number; pageSize: number; counts: Partial<Record<EmploymentStatus, number>> };

export type DepartmentNode = {
  id: string; code: string; name: string; costCenter: string | null; plannedHeadcount: number | null; isActive: boolean; parentId: string | null;
  head: { id: string; code: string; name: string } | null; directHeadcount: number; designations: number;
};
export type Department = DepartmentNode & { headcount: number; subDepartments: DepartmentNode[] };

export type Designation = { id: string; title: string; grade: string; eligibility: string; department: { id: string; name: string }; holders: number; payBandMin: number | null; payBandMax: number | null; restrictedFields: SensitiveField[] };

export type TreeNode = { id: string; code: string; name: string; managerId: string | null; status: EmploymentStatus; designation: string; department: string; subDepartment: string | null };
export type OrgStructure = {
  company: string; employees: number;
  departments: { id: string; code: string; name: string; head: { name: string } | null; posts: Post[]; subDepartments: { id: string; code: string; name: string; posts: Post[] }[] }[];
};
type Post = { title: string; grade: string; employees: { id: string; code: string; name: string }[] };
export type Headcount = { id: string; name: string; plannedHeadcount: number | null; headcount: number; posts: number; onProbation: number; onNotice: number };
export type RoutingPreview = { scenario: string; slaHours: number; steps: { label: string; approver: string | null }[] };

export type ReviewDocument = { id: string; title: string; category: string; status: 'PENDING' | 'VERIFIED' | 'REJECTED'; fileId: string | null; file: { originalName: string } | null; uploadedAt: string; employee: { id: string; code: string; name: string }; verifiedBy: string | null; reviewNote: string | null };
export type ProfileChange = { id: string; employee: { id: string; code: string; name: string }; changes: Record<string, { from: string | null; to: string | null; label: string; restricted?: boolean }>; reason: string; status: string; submittedAt: string; canApprove: boolean; reviewNote: string | null };
export type AccessRequest = { id: string; fullName: string; email: string; employeeCode: string | null; department: string | null; status: 'PENDING' | 'APPROVED' | 'REJECTED'; createdAt: string };
export type StatusChange = { from: EmploymentStatus; to: EmploymentStatus; effectiveDate: string; reason: string; changedBy: string | null; at: string };

export type ChecklistTemplate = { id: string; kind: 'ONBOARDING' | 'OFFBOARDING'; name: string; tasks: { label: string; owner: string }[] };
export type Checklist = {
  id: string; kind: 'ONBOARDING' | 'OFFBOARDING'; status: 'OPEN' | 'COMPLETED' | 'CANCELLED'; personName: string; title: string; keyDate: string;
  employee: { id: string; code: string; name: string } | null; progress: { done: number; total: number };
  tasks: { id: string; label: string; owner: string; done: boolean; doneBy: string | null; doneAt: string | null }[];
};

export type AssetStatus = 'IN_STOCK' | 'ALLOCATED' | 'RETURN_DUE' | 'RETIRED';
export type AssetItem = { id: string; tag: string; type: string; model: string; serialNo: string | null; status: AssetStatus; condition: string; notes: string; holder: { id: string; code: string; name: string; status: EmploymentStatus; since: string } | null };
export type AssetList = { data: AssetItem[]; totals: { total: number; allocated: number; inStock: number; returnDue: number; retired: number }; types: string[] };
