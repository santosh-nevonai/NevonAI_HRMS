# HRMS (Human Resource Management System)
## Feature List & Scope of Work

---

## 1. Project Overview

The HRMS is designed to digitize and centralize all HR operations — from hire to retire — covering employee data, attendance, payroll, performance, and compliance, with **role-based access control (RBAC)** enforced across every module.

---

## 2. Core Modules & Feature List

### 2.1 Employee Management
- Employee master database (personal, contact, bank, statutory details)
- Document upload & storage (ID proofs, certificates, contracts)
- **Department management** (create/edit departments, assign department head, cost center mapping)
- **Post/Designation management** (create designations, map to department & grade/level, define eligibility)
- **Employee Tree (organization hierarchy)**
  - Visual tree view of company → department → sub-department → post → employee
  - Drag-and-drop reassignment of reporting lines
  - Each employee mapped to exactly one department, one post/designation, and one direct reporting manager
  - Tree drives routing for approvals (leave, regularization, expense) — requests automatically flow to the mapped reporting manager, with escalation to the next node if no action within SLA
  - Department/Post-wise headcount and org-chart export (PDF/image)
- Employee self-service (ESS) profile portal
- Onboarding & offboarding workflows
- Asset allocation tracking (laptop, ID card, etc.)

### 2.2 Attendance & Time Management
- geo-tagged / web check-in-check-out
- Shift scheduling & roster management
- Overtime tracking
- Holiday calendar management

**Leave Approval (via Employee Tree)**
- Employee applies leave → request routes automatically to the direct reporting manager as per the employee tree
- Configurable multi-level approval (Manager → Department Head → HR), skip-level escalation on SLA breach
- Leave balance auto-updates on approval; rejection with mandatory remarks
- Department Head/HR override access for exceptions
- Leave calendar view per department/team to check overlaps before approval

**Attendance Regularization (via Employee Tree)**
- Employee raises regularization request (missed punch, wrong in/out, WFH) with reason
- Request routed to direct reporting manager first, then HR for final sign-off (configurable)
- Approve/reject/partial-approve with audit remarks
- Monthly regularization limit & alerts for repeated requests
- Department-wise regularization reports for HR review

### 2.3 Payroll Management
- Salary structure configuration (CTC breakup)
- Automated payroll processing
- Statutory compliance (PF, ESI, TDS, PT, gratuity)
- Payslip generation & distribution
- Reimbursement & expense claims
- Full & final settlement processing
- Loan/advance management

### 2.4 Performance Management
- Goal setting (KRA/KPI/OKR)
- Continuous feedback & 1:1 tracking
- 360-degree appraisal cycles
- Self-assessment & manager review
- Performance improvement plans (PIP)
- Rating & promotion recommendations

### 2.5 Recruitment & Onboarding
- Job requisition & approval workflow
- Candidate database & applicant tracking system (ATS)
- Interview scheduling & feedback capture
- Offer letter generation
- Pre-boarding document collection

### 2.6 Learning & Development
- Training calendar & nominations
- Course/content library
- Certification tracking
- Training feedback & effectiveness reports

### 2.7 Compliance & Documentation
- Statutory register maintenance
- Policy repository & acknowledgment tracking
- Audit trail for all HR actions
- Grievance / disciplinary case management

### 2.8 Analytics & Reporting
- HR dashboards (headcount, attrition, attendance trends)
- Payroll cost reports
- Custom report builder
- Export to Excel/PDF

### 2.9 Communication & Engagement
- Announcements & notice board
- Employee surveys/polls
- Helpdesk/ticketing for HR queries

---

## 3. Role-Based Permission Structure (Mandatory)

Every module above must enforce RBAC. Suggested role hierarchy:

| Role | Access Scope |
|---|---|
| **Super Admin** | Full system access, role/permission configuration, system settings |
| **HR Admin** | Full access to employee data, payroll, compliance, reports (org-wide) |
| **HR Executive** | Operational access — onboarding, attendance, leave approvals (assigned scope) |
| **Department Head** | Full view of department's employee tree; approve leave/regularization escalated from managers; department-wise reports |
| **Reporting Manager** | View & approve direct reports' leave and attendance regularization (per employee tree mapping); no payroll/compliance access |
| **Finance/Payroll Officer** | Payroll processing, statutory filings, reimbursement approvals only |
| **Employee (ESS)** | Self view/edit of own profile, apply leave, view own payslips, submit claims |
| **Recruiter** | Access limited to ATS module and candidate data only |
| **Auditor (Read-only)** | View-only access to compliance and audit logs, no edit rights |

**Permission granularity required:**
- Module-level access (enable/disable per role)
- Action-level access (view / create / edit / approve / delete)
- Data-level scope (self / team / department / organization)
- Field-level restrictions for sensitive data (salary, bank details visible only to Payroll/Admin)
- Approval hierarchy configuration (multi-level workflows)
- Full audit log of who accessed/changed what, and when

---

## 4. Scope of Work

### Phase 1 — Discovery & Design (Week 1–2)
- Requirement gathering & process mapping
- Role/permission matrix finalization
- UI/UX wireframes & database schema design

### Phase 2 — Core Development (Week 3–8)
- Employee Management module
- Attendance & Leave module
- RBAC engine implementation
- Admin panel & configuration settings

### Phase 3 — Payroll & Compliance (Week 9–12)
- Payroll engine & statutory compliance setup
- Payslip & reports generation
- Reimbursement/claims module

### Phase 4 — Performance, Recruitment & L&D (Week 13–16)
- Performance appraisal module
- ATS/recruitment module
- Training & development module

### Phase 5 — Analytics, Testing & Deployment (Week 17–20)
- Dashboard & reporting engine
- Integration testing (payroll, biometric devices, email/SMS)
- UAT with client team
- Security testing & role-permission audit
- Deployment, training, and go-live support

### Deliverables
- Fully functional web application (+ mobile app if scoped)
- Admin & user documentation
- Role/permission configuration guide
- Source code & deployment package
- 30/60/90-day post-launch support (as agreed)

### Out of Scope (unless added)
- Third-party payroll/tax filing integrations beyond one system
- Custom mobile biometric hardware procurement
- Multi-country payroll compliance (unless specified)

---

## 5. Assumptions
- Client will provide statutory/compliance rules applicable to their region
- One round of UAT feedback is included per phase
- Data migration from legacy system (if any) is a separate scoped effort
