# NevonAI HRMS — API Plan, Phases & Status

| | |
|---|---|
| **Database** | PostgreSQL, database `nevonai_hrms` |
| **Where the API lives** | Next.js route handlers in `src/app/api/**/route.ts` → `src/server/services` → `src/server/repositories` → `src/server/db` (Prisma, schema in `prisma/`) |
| **Last updated** | 27 Nov 2026 |
| **Overall status** | Phase 1 built: the foundation, Me, Time & leave, Workforce, Company and Payroll run on `nevonai_hrms`. Payroll uses **placeholder statutory rules** until the client confirms theirs. |

---

## 1. Phase overview

| Phase | Scope | Depends on | Status |
|---|---|---|---|
| **1** | Foundation (auth, RBAC enforcement, audit, approvals engine, files, notifications) + **Me**, **Company**, **Workforce**, **Time & leave**, **Payroll** | — | In progress |
| **2** | Performance, Recruitment, Learning | Phase 1 | Not started |
| **3** | Compliance, Analytics & reports, Engagement, Administration | Phases 1–2 | Not started |
| **4** | Integrations & hardening (biometric devices, email/SMS, payroll filing, webhooks, security, deployment) | Phases 1–3 | Not started |

Each phase ships with its UI wired to the real API (the sample data for those pages is removed), plus tests. A phase is **Done** only when its exit criteria (below) are met.

**Why foundation sits inside Phase 1:** every Phase 1 module needs sign-in, permission checks, data scope, field masking, audit logging and the approval engine (leave, regularization, overtime, claims, loans and F&F all route through it). Role and workflow **editing** screens stay in Phase 3 (Administration); Phase 1 runs on the default matrix and workflows, seeded from `src/constants/rbac.ts`.

---

## 2. Conventions (all phases)

- **Paths:** `/api/<resource>`, matching the `src/app/api/` folder layout. Plural nouns, kebab-case. Actions that aren't CRUD use a sub-resource, such as `POST /api/approvals/{id}/decision`.
- **Permissions:** shown as `module.action`, using the keys in `src/types/rbac.ts` (`ess`, `company`, `employees`, `time`, `payroll`, …; actions `view`, `create`, `edit`, `approve`, `delete`). Every handler checks permission **and** data scope (Self / Team / Department / Organization) on the server; the UI's hiding is convenience only.
- **Field masking:** salary, bank and statutory fields are returned as `null` with `restrictedFields: [...]` unless the role has field access. An employee always sees their own record in full.
- **Audit:** every create, update, delete, approval decision, permission change, export and sensitive-field view writes an audit entry (actor, role, action, record, detail, IP, time).
- **Validation:** request bodies and queries validated with a schema library (Zod); 400 responses list field errors.
- **Responses:** JSON. Lists are `{ data, page, pageSize, total }`. Errors are `{ error: { code, message, details? } }` with 400 / 401 / 403 / 404 / 409 / 422 / 429.
- **Out-of-scope records** return 404, not 403, so their existence isn't leaked.
- **Money:** decimal strings in rupees (`"125000.00"`), never floats. **Dates:** ISO 8601; business dates are IST.
- **Idempotency:** payroll steps, payslip publishing and filing actions accept an `Idempotency-Key` header.
- **Tests:** unit tests for services (payroll maths, approval routing, scope rules), integration tests per endpoint against a test database, and one end-to-end smoke flow per phase (`tests/unit`, `tests/integration`, `tests/e2e`).

---

## 3. Phase 1 — Foundation + Me, Company, Workforce, Time & leave, Payroll

### 3.0 Foundation (prerequisite for the modules below)

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/api/auth/login` | public | Email + password; sets an HttpOnly session cookie. Lockout after 5 failed attempts; rate limited. |
| POST | `/api/auth/logout` | signed in | Ends the session. |
| GET | `/api/auth/session` | signed in | User, employee, role, permission matrix, field access. Replaces the UI's role switcher data. |
| POST | `/api/auth/password/forgot` | public | Always 202; sends the reset link (email delivery arrives in Phase 4; logged until then). |
| POST | `/api/auth/password/reset` | public | Token + new password. |
| POST | `/api/auth/password/change` | signed in | Ends the user's other sessions. |
| POST | `/api/auth/access-requests` | public | The `/register` page. Creates a request for HR to approve. |
| GET / PATCH | `/api/auth/access-requests`, `/{id}` | `employees.create` | HR reviews and approves; approval creates the user. |
| GET | `/api/rbac/roles` | signed in | Read-only roles and matrix (editing is Phase 3). |
| POST | `/api/files` | signed in | Upload (documents, receipts). Type and size checked; stored outside the web root. |
| GET | `/api/files/{id}` | owner or scope | Short-lived download link. |
| GET | `/api/notifications`, PATCH `/{id}` | signed in | In-app notifications (approvals waiting, decisions made). |
| POST | `/api/jobs/escalations` | scheduler secret | Runs SLA escalation: moves overdue approvals to the next node in the employee tree. |

Internal services (no endpoint of their own): **RBAC guard** (permission + scope + masking), **audit writer**, **approval workflow engine** (builds chains from the employee tree and the default workflows, tracks SLA, escalates).

### 3.1 Me (self-service)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/me/dashboard` | `ess.view` | Today's attendance, leave balances, last week's hours, birthdays, next holiday. |
| GET | `/api/me/profile` | `ess.view` | Own record, unmasked. |
| POST | `/api/me/profile/change-requests` | `ess.create` | Changes go to HR for verification, not straight into the record. |
| GET / POST | `/api/me/documents` | `ess.view` / `ess.create` | Own documents; uploads start as "Pending" verification. |
| POST | `/api/me/attendance/clock-in` | `ess.create` | Optional geo (lat, lng, accuracy); server decides inside or outside the geofence. |
| POST | `/api/me/attendance/clock-out` | `ess.create` | |
| GET | `/api/me/attendance?from&to` | `ess.view` | Log plus summary (worked hours, weekly average). |
| GET / POST | `/api/me/regularizations` | `ess.view` / `ess.create` | Missed punch, wrong in/out, WFH. Warns at the monthly limit (3). |
| GET | `/api/me/leave/balances` | `ess.view` | Net of pending requests. |
| GET / POST | `/api/me/leave/requests` | `ess.view` / `ess.create` | Validates balance, overlap and dates; routes via the employee tree. |
| POST | `/api/me/leave/requests/{id}/cancel` | `ess.edit` | Only while pending, or before the start date. |
| GET | `/api/me/payslips`, `/{id}`, `/{id}/pdf` | `ess.view` | Published payslips only. |
| GET / POST | `/api/me/claims` | `ess.view` / `ess.create` | Receipt via `/api/files`. |
| GET / POST | `/api/me/loans` | `ess.view` / `ess.create` | View loans; request an advance. |
| GET | `/api/me/tax-documents` | `ess.view` | Form 16, investment declarations. |

### 3.2 Company

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/directory?search&department` | `company.view` | Non-sensitive fields only (name, designation, department, location, photo). |
| GET | `/api/holidays?year` | `company.view` | |
| POST / PATCH / DELETE | `/api/holidays`, `/{id}` | `time.edit` | Per-location holiday lists. |
| GET | `/api/birthdays?upcoming=30` | `company.view` | Respects an employee's opt-out. |

### 3.3 Workforce (employee management)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/employees?search&department&status&page` | `employees.view` | Scoped and masked. |
| POST | `/api/employees` | `employees.create` | Requires one department, one designation and one manager. |
| GET / PATCH | `/api/employees/{id}` | `employees.view` / `employees.edit` | Viewing unmasked sensitive fields is audited. |
| POST | `/api/employees/{id}/status` | `employees.edit` | Probation, notice period, exit. Exit starts offboarding and F&F. |
| GET | `/api/employees/export` | `employees.view` | Excel or CSV, masked per role, audited. |
| GET / POST | `/api/employees/{id}/documents` | `employees.view` / `employees.edit` | |
| PATCH | `/api/employees/{id}/documents/{docId}` | `employees.edit` | Verify or reject. |
| GET / POST / PATCH / DELETE | `/api/departments`, `/{id}` | `employees.*` | Sub-departments via `parentId`; head; cost center. Delete = deactivate when people are assigned. |
| GET / POST / PATCH / DELETE | `/api/designations`, `/{id}` | `employees.*` | Department, grade, pay band (salary-masked), eligibility. |
| GET | `/api/org/tree` | `employees.view` | Scoped reporting tree. |
| GET | `/api/org/structure` | `employees.view` | Company → department → sub-department → post → employee. |
| PATCH | `/api/employees/{id}/manager` | `employees.edit` | Drag-and-drop reassignment. Rejects cycles; re-routes that person's pending approvals. |
| GET | `/api/org/routing-preview/{employeeId}` | `employees.view` | The approval chain a request from this person would follow. |
| GET | `/api/org/headcount` | `employees.view` | By department and post. |
| GET / POST | `/api/lifecycle?kind=onboarding\|offboarding` | `employees.view` / `employees.create` | Start from a checklist template. |
| PATCH | `/api/lifecycle/{id}/tasks/{taskId}` | `employees.edit` | |
| GET / POST / PATCH | `/api/lifecycle/templates` | `employees.edit` | |
| GET / POST / PATCH | `/api/assets`, `/{id}` | `employees.*` | |
| POST | `/api/assets/{id}/assign`, `/api/assets/{id}/return` | `employees.edit` | Returns feed F&F clearance. |

### 3.4 Time & leave

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/approvals?queue=pending\|escalated\|done&kind` | `time.view` | Items routed to the caller (leave, regularization, overtime). |
| POST | `/api/approvals/{id}/decision` | `time.approve` | `approve` \| `reject` \| `partial` (with dates); remarks required on reject. Final leave approval updates the balance. |
| POST | `/api/approvals/{id}/override` | `time.approve` + department head or HR | Acts on escalated items. |
| GET / POST / PATCH | `/api/leave/types`, `/{id}` | `time.view` / `time.edit` | Accrual, carry-forward, encashment rules. |
| POST | `/api/leave/balances/adjust` | `time.edit` | Manual adjustment with reason; audited. |
| GET | `/api/leave/calendar?month&department` | `time.view` | Team leave with overlap days flagged. |
| GET | `/api/attendance?date&department` | `time.view` | Team attendance and geofence status. |
| POST | `/api/attendance/import` | `time.edit` | CSV punch import (live device sync is Phase 4). |
| GET / POST / PATCH | `/api/geofences`, `/{id}` | `time.edit` | Office locations and radius. |
| GET / POST / PATCH | `/api/shifts`, `/{id}` | `time.view` / `time.edit` | Timing and grace period. |
| GET / PUT | `/api/roster?week` | `time.view` / `time.edit` | Bulk update. |
| POST | `/api/roster/publish` | `time.edit` | Notifies the team. |
| GET / POST | `/api/overtime` | `time.view` / `ess.create` | |
| POST | `/api/overtime/{id}/decision` | `time.approve` | Approved hours flow into the payroll inputs. |
| GET | `/api/attendance/reports/regularization?month` | `time.view` | By department; export. |
| GET | `/api/attendance/alerts` | `time.view` | Monthly regularization limit breaches. |

### 3.5 Payroll

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET / POST | `/api/payroll/runs` | `payroll.view` / `payroll.create` | One run per month. |
| GET | `/api/payroll/runs/{id}` | `payroll.view` | Step status and totals (masked by salary access). |
| GET | `/api/payroll/runs/{id}/register` | `payroll.view` | Per-employee gross, deductions and net; export. |
| GET | `/api/payroll/runs/{id}/variances` | `payroll.view` | Changes against last month (overtime, loss of pay, new joiners). |
| POST | `/api/payroll/runs/{id}/steps/{step}` | `payroll.edit`; `payroll.approve` for the approval step | Lock inputs → compute → review → approve → disburse. Idempotent. Inputs are frozen after locking. |
| GET | `/api/payroll/runs/{id}/bank-file` | `payroll.approve` | After approval only; audited. |
| POST | `/api/payroll/runs/{id}/payslips/publish` | `payroll.approve` | Makes payslips visible in Me. |
| GET / POST / PATCH | `/api/salary-structures`, `/{id}` | `payroll.view` / `payroll.edit` | Components and calculation rules by grade. |
| POST | `/api/salary-structures/preview` | `payroll.view` | The CTC breakup calculator. |
| GET / PUT | `/api/employees/{id}/compensation` | `payroll.view` / `payroll.edit` | CTC, structure, effective date; history kept. |
| GET / PUT | `/api/statutory/config` | `payroll.view` / `payroll.edit` | PF, ESI, PT slabs, TDS regime, gratuity; per state. Rules supplied by the client. |
| GET | `/api/statutory/filings?period` | `payroll.view` | Due calendar. |
| GET | `/api/statutory/filings/{id}/file` | `payroll.view` | Generated return file (e.g. PF ECR text). |
| POST | `/api/statutory/filings/{id}/mark-filed` | `payroll.approve` | Challan reference and date. |
| GET | `/api/claims?stage` | `payroll.view` | Finance queue (manager stage approved via line manager). |
| POST | `/api/claims/{id}/decision` | `payroll.approve` (finance), manager for the first stage | Approved claims go into the next payroll run. |
| GET | `/api/loans`, `/{id}/schedule` | `payroll.view` | |
| POST | `/api/loans/{id}/decision` | `payroll.approve` | Approval sets the EMI schedule, deducted in payroll. |
| GET / POST | `/api/settlements` | `payroll.view` / `payroll.create` | Created when an exit is confirmed. |
| GET | `/api/settlements/{id}` | `payroll.view` | Earnings, recoveries, encashment, gratuity, net. |
| PATCH | `/api/settlements/{id}/clearances/{key}` | owner team | Manager, IT assets, finance, HR. |
| POST | `/api/settlements/{id}/approve` | `payroll.approve` | Only when all clearances are done. |
| GET | `/api/settlements/{id}/statement` | `payroll.view` | PDF. |

### 3.6 Phase 1 data model (new tables)

Users, sessions, password resets, access requests · roles, role permissions, role field access · audit log · files · notifications · approval requests and steps, workflow definitions (seeded) · departments, designations, employees, employee documents, profile change requests · lifecycle checklists, tasks, templates · assets and assignments · holidays · attendance punches, geofences, regularizations · leave types, balances, ledger, requests · shifts, roster entries · overtime · salary structures and components, employee compensation · payroll runs, run lines, variances, payslips · statutory config and filings · claims · loans and instalments · settlements and clearances.

### 3.7 Phase 1 exit criteria

- [ ] Every Phase 1 page in the UI reads and writes through the API; its sample data is removed.
- [ ] The nine roles get the access the matrix describes: integration tests cover allow, deny, data scope and masking for each Phase 1 module.
- [ ] Approval routing follows the employee tree, escalates on SLA breach, and re-routes when a manager changes.
- [ ] A full payroll run for the sample company reconciles: gross − deductions = net per employee and in total; bank file and payslips match the register.
- [ ] Every mutation appears in the audit log.
- [ ] `/api/auth/*` is rate limited; passwords are hashed with Argon2id; session cookies are HttpOnly, Secure and SameSite.

---

## 4. Phase 2 — Performance, Recruitment, Learning

| Area | Endpoints |
|---|---|
| **Goals** | `GET/POST /api/goals`, `PATCH /api/goals/{id}`, `POST /api/goals/{id}/check-ins` |
| **Feedback & 1:1s** | `GET/POST /api/feedback`, `GET/POST /api/one-on-ones`, `PATCH /api/one-on-ones/{id}` |
| **Appraisal cycles** | `GET/POST /api/appraisal-cycles`, `POST /api/appraisal-cycles/{id}/advance`, `GET /api/appraisal-cycles/{id}/participants`, `PUT /api/appraisals/{id}/self`, `PUT /api/appraisals/{id}/peer`, `PUT /api/appraisals/{id}/manager` |
| **PIPs** | `GET/POST /api/pips`, `PATCH /api/pips/{id}/milestones/{milestoneId}`, `POST /api/pips/{id}/close` |
| **Ratings & promotions** | `GET /api/calibration/{cycleId}` (9-box), `POST /api/recommendations/{id}/decision` |
| **Requisitions** | `GET/POST /api/requisitions`, `POST /api/requisitions/{id}/decision` |
| **Candidates (ATS)** | `GET/POST /api/candidates`, `GET/PATCH /api/candidates/{id}`, `POST /api/candidates/{id}/stage` |
| **Interviews** | `GET/POST /api/interviews`, `POST /api/interviews/{id}/scorecards` |
| **Offers & pre-boarding** | `POST /api/offers`, `POST /api/offers/{id}/send`, `GET /api/offers/{id}/pdf`, `GET /api/preboarding/{candidateId}`, `POST /api/preboarding/{candidateId}/documents` (candidate link with a one-time token); a hire creates the employee and onboarding (Phase 1 APIs) |
| **Learning** | `GET/POST /api/trainings`, `POST /api/trainings/{id}/nominations`, `GET/POST /api/courses`, `PATCH /api/courses/{id}/progress`, `GET/POST /api/certifications`, `GET /api/learning/effectiveness`, `POST /api/trainings/{id}/feedback` |

**Exit criteria:** pages wired to the API; candidate data is visible only to Recruitment roles; PIPs are visible only to the employee, their manager, department head and HR; hiring a candidate creates the employee record and onboarding checklist.

---

## 5. Phase 3 — Compliance, Analytics, Engagement, Administration

| Area | Endpoints |
|---|---|
| **Statutory registers** | `GET /api/registers`, `GET /api/registers/{id}/export?format=pdf\|xlsx`, `POST /api/registers/regenerate` |
| **Policies** | `GET/POST /api/policies`, `POST /api/policies/{id}/versions`, `POST /api/policies/{id}/acknowledge`, `GET /api/policies/{id}/acknowledgments` |
| **Audit trail** | `GET /api/audit?actor&action&entity&from&to`, `GET /api/audit/export` (read-only; entries are written from Phase 1) |
| **Grievances & cases** | `GET/POST /api/cases` (anonymous grievances supported), `PATCH /api/cases/{id}`, `POST /api/cases/{id}/notes` |
| **HR dashboard** | `GET /api/analytics/headcount`, `/attrition`, `/attendance` (scoped) |
| **Payroll cost** | `GET /api/analytics/payroll-cost?from&to&groupBy=department` (needs salary field access) |
| **Report builder** | `GET /api/reports/datasets`, `POST /api/reports/run`, `POST /api/reports/export`, `GET/POST /api/reports/saved`, `PUT /api/reports/saved/{id}/schedule` (columns limited by field access) |
| **Announcements** | `GET/POST /api/announcements`, `PATCH /api/announcements/{id}` (pin, audience) |
| **Surveys & polls** | `GET/POST /api/surveys`, `POST /api/surveys/{id}/responses`, `GET /api/surveys/{id}/results` (anonymous surveys store no respondent link) |
| **Helpdesk** | `GET/POST /api/tickets`, `PATCH /api/tickets/{id}`, `POST /api/tickets/{id}/comments` |
| **Roles & permissions** | `PUT /api/rbac/roles/{key}/permissions`, `PUT /api/rbac/roles/{key}/field-access`, `POST /api/rbac/roles/{key}/reset` (a Super Admin can't remove their own admin access) |
| **Approval workflows** | `GET /api/workflows`, `PUT /api/workflows/{id}` (levels, SLA hours, escalation) |
| **Settings** | `GET/PUT /api/settings/company`, `GET/PUT /api/settings/notifications` |

**Exit criteria:** pages wired to the API; permission changes take effect on the user's next request; report exports never include restricted fields; the auditor role is strictly read-only.

---

## 6. Phase 4 — Integrations & hardening

| Item | Detail |
|---|---|
| **Biometric devices** | `POST /api/webhooks/devices/punches`, with per-device API keys and signed payloads; de-duplicates punches; replaces the Phase 1 CSV import as the main source |
| **Email & SMS** | Delivery for password reset, approvals, payslips and escalations; templates; per-user preferences |
| **Payroll / tax filing** | One external filing integration (SOW limit); `POST /api/webhooks/filing` for status callbacks |
| **Webhook security** | Signature verification, replay protection, retry handling for every `src/app/api/webhooks/*` endpoint |
| **Data protection** | Encryption at rest for bank, PAN, UAN and ESI fields; retention rules; backups and restore drill |
| **Security testing** | Role-permission audit, OWASP Top 10 review, dependency scanning, load test on payroll compute and month-end attendance |
| **Deployment** | Production environment, migrations in CI, monitoring, alerting, runbook; UAT and go-live support (SOW Phase 5) |

---

## 7. Status tracker

Update this table as work progresses. Statuses: Not started · In progress · Blocked · In review · Done.

| Phase | Workstream | Status | Owner | Notes |
|---|---|---|---|---|
| 1 | Foundation (database, auth, RBAC guard, audit, files, notifications, approval engine) | In review | — | All section 3.0 endpoints are built. Approval create, escalate and cancel are verified on the database; decisions and their outcomes are unit-tested (7.3) |
| 1 | Me (self-service) | Done | — | All section 3.1 endpoints are built, wired to the UI and verified (section 7.2). Requests can now be approved via Time & leave |
| 1 | Company | In review | — | Directory, birthdays (with opt-out), holiday lists per location with HR editing, and the company profile used on payslips. Reads and refusals verified (40/40); writes not exercised on the database (read-only, as for the last two modules). See 7.5 |
| 1 | Workforce | In review | — | All section 3.3 endpoints are built and wired to the UI, plus HR review of documents and profile changes. Reads and permission refusals verified (55/55); writes not exercised on the database (you chose read-only). See 7.4 |
| 1 | Time & leave | In review | — | All section 3.4 endpoints are built and wired to the UI. Reads verified on the database; decisions verified by unit tests only (you chose read-only checks). See 7.3 |
| 1 | Payroll | In review | — | Built on configurable **placeholder** rules. Every section 3.5 endpoint exists and the six Payroll pages run on the API. Read-only API checks pass 69/69. The **November 2026 run was done end to end on the database and kept as demo data** (37/37 checks). See 7.6 |
| 2 | Performance | Not started | — | |
| 2 | Recruitment | Not started | — | |
| 2 | Learning | Not started | — | |
| 3 | Compliance | Not started | — | |
| 3 | Analytics & reports | Not started | — | |
| 3 | Engagement | Not started | — | |
| 3 | Administration | Not started | — | |
| 4 | Integrations & hardening | Not started | — | |

### 7.1 Phase 1 · Foundation — progress detail

**Database `nevonai_hrms`** (PostgreSQL 18, localhost)
- Owned by a dedicated login, `nevonai_hrms_app`, which is not a superuser. Its connection is `DATABASE_URL` in `.env`; the superuser login is kept as `DATABASE_ADMIN_URL` for setup tasks only.
- Migration `20261127092024_phase1_foundation` creates: roles, role permissions, field access, users, sessions, password resets, access requests, audit log, files, notifications, approval workflows, requests and steps, departments, designations, employees.
- Seed (`npm run db:seed`): 9 roles with the default matrix; 6 departments and 10 sub-departments; 16 designations; 16 employees with reporting lines; 6 approval workflows; 9 development logins, one per role, with the password `NevonDemo26!`. The seed refuses to run in production.
- Note: an unrelated database, `Nevonai-HRMS` (39 tables, owned by `NevonaAI`), exists on the same server. It was not touched.

**Endpoints built** (all of section 3.0)

| Endpoint | Built | Verified on `nevonai_hrms` |
|---|---|---|
| `GET /api/health` | ✅ | ✅ 200, database up |
| `POST /api/auth/login` | ✅ | ✅ 204 with an HttpOnly cookie; wrong password gives 401; a bad body gives 400 with field errors |
| `POST /api/auth/logout` | ✅ | ✅ Session removed; a later `GET /api/auth/session` gives 401 |
| `GET /api/auth/session` | ✅ | ✅ Returns user, role, employee, permissions and field access for each role tested |
| `POST /api/auth/password/forgot`, `/reset`, `/change` | ✅ | ⏳ Not exercised, because they write tokens or passwords; typecheck and build only |
| `POST /api/auth/access-requests`, `GET`, `PATCH /{id}` | ✅ | ⚠️ `GET` checked: ESS gets 403, HR Admin gets 200. Submit and approve not exercised |
| `GET /api/rbac/roles` | ✅ | ✅ 9 roles |
| `POST /api/files`, `GET /api/files/{id}` | ✅ | ⚠️ Unknown id gives 404. Upload not exercised |
| `GET /api/notifications`, `POST`, `PATCH /{id}` | ✅ | ✅ List returns `{ data, unread }` |
| `POST /api/jobs/escalations` | ✅ | ✅ Wrong secret gives 401; with `JOB_SECRET` gives 200 `{ checked: 0, escalated: 0 }` |

**Internal services:**
- RBAC guard (`requireAuth`, `requirePermission`), data-scope filter and field masking.
- Audit writer. Verified: LOGIN, LOGIN_FAILED and LOGOUT rows are recorded, with actor and role.
- Notification service.
- File storage, with type, size and file-signature checks.
- Approval engine: routing via the employee tree, decisions with mandatory remarks on reject, partial approval, a guard against two people deciding at once, and SLA escalation to the approver's manager.

**Tests:** 19 unit tests pass (`npm test`), covering approval routing and the permission and masking rules. There are no database tests, because you chose not to have a separate test database. Until the module workstreams exercise them, the approval engine's database paths and the write flows above are checked only by typecheck and build.

**UI wired to the API:**
- Sign-in, with a development account picker, and sign-out.
- Role, permissions and field access driven by the session.
- Forgot password, and `/reset-password` for both resets and first-time invites.
- Request access, and change password (My profile).
- Super Admins can preview the UI as another role; the API always enforces the real role.

**Known limits and follow-ups**
- Login rate limiting is held in process memory. That's fine for one server; move it to a shared store before running several (Phase 4).
- In development, reset and invite links are printed to the server log; email delivery is Phase 4.
- Lockout after 5 failed logins is implemented but wasn't triggered during verification, because it would lock a seeded account for 15 minutes.
- The escalation job needs a scheduler to call it (for example every 15 minutes). That isn't set up yet.

### 7.2 Phase 1 · Me (self-service) — progress detail

**Database:** migration `20261127102208_phase1_me` adds:
- holidays and geofences
- attendance records and regularizations
- leave types, the leave ledger and leave requests
- payslips, claims, loans
- employee documents and profile change requests
- a date of birth on employees

The seed (`prisma/seed-me.ts`, idempotent) adds:
- 7 holidays and 5 office geofences
- 4 leave types, with 2026 opening balances matching the earlier UI (CL 6, SL 5, EL 8, CO 1)
- dates of birth
- attendance for weekdays 2–26 Nov 2026; Samir's 16–20 Nov match the old sample chart
- payslips: September and October published, November a draft until the 30 Nov run
- sample settled claims, active and closed loans, and Samir's documents

**Endpoints:** all of section 3.1 is built, verified on `nevonai_hrms` with the seeded accounts.

| Endpoint | Verified |
|---|---|
| `GET /api/me/dashboard` | ✅ Attendance status, last week's hours, balances, next holiday, birthdays (Ananya today), approvals waiting |
| `GET /api/me/profile`, `POST /api/me/profile/change-requests` | ✅ Own record unmasked; change request goes Pending and notifies HR; invalid IFSC gives 400 |
| `GET`/`POST /api/me/documents` | ✅ Upload starts Pending; owner and org-wide HR can download; another department's manager gets 404 |
| `POST /api/me/attendance/clock-in`, `/clock-out`, `GET /api/me/attendance` | ✅ Inside the geofence is detected; 5 km away is flagged outside; double clock-in gives 409; clock-out when not clocked in gives 422; a bad range gives 422 |
| `GET`/`POST /api/me/regularizations` | ✅ Counts against the monthly limit of 3; a duplicate day gives 409; a future date gives 422 |
| `GET /api/me/leave/balances`, `GET`/`POST /api/me/leave/requests`, `POST …/{id}/cancel` | ✅ Working days exclude weekends and holidays; pending days are held; overlap gives 409; over balance, weekend-only and past dates give 422; cancel restores the balance and cancels the approval |
| `GET /api/me/payslips`, `/{id}`, `/{id}/pdf` | ✅ Published payslips only; gross − deductions = net; the PDF renders; another employee's payslip gives 404 |
| `GET`/`POST /api/me/claims` | ✅ Receipt upload (file type checked from its contents); over ₹10,000 routes to the manager then Finance; a receipt can't be reused |
| `GET`/`POST /api/me/loans` | ✅ Request routes manager → HR Admin → Finance; one open request at a time; limit is 3 months' CTC |
| `GET /api/me/tax-documents` | ✅ Empty until payroll publishes Form 16 |

**Approval engine, now verified on the database:** create (routing from the employee tree, notification to the approver), SLA escalation (an overdue step moved from Samir to his manager Rahul Verma), and cancel. Deciding (approve or reject) arrives with the Time & leave approvals endpoint.

**Verification method:** 40 checks were run as Arjun Mehta, with Samir and Karan as approvers and observers. The test rows, approvals, notifications and uploaded files were deleted afterwards. Their audit-log entries remain, as the log is append-only. Unit tests: 25 passing, including the IST date maths, working-day counts and geofence distance.

**UI wired to the API:** Home, Attendance (with geo-tagged clock-in), Leaves (apply and cancel, with approval progress), Payslips & claims (payslip view and PDF, claims with receipt, advance requests, tax documents), and My profile (details, change requests, documents, change password). Birthday wishes and announcements stay as browser demos until Engagement (Phase 3).

**Known limits and follow-ups**
- Approvals can't be acted on yet. Requests stay Pending until the Time & leave workstream adds `POST /api/approvals/{id}/decision`, and that is where final approval deducts leave, applies regularizations and marks claims approved.
- Leave that spans a new year must be split into two requests (balances are per year). Half-days are not supported yet.
- Profile changes and uploaded documents wait for HR review screens (Workforce workstream).
- Payslip PDFs use a built-in renderer: text only, with ₹ shown as "Rs.". Decision #6 (PDF generation) is still open.
- In production the session cookie is marked Secure. Browsers accept it on `http://localhost`; other plain-HTTP hosts need HTTPS.

### 7.3 Phase 1 · Time & leave — progress detail

**Database:** migration `20261127112347_phase1_time` adds shifts, roster entries and overtime entries, plus `approvedDays` and `approvedDates` on leave requests for partial approval.

The seed (`prisma/seed-time.ts`, idempotent) adds:
- the General, Morning and Night shifts
- this week's roster (published) and next week's (draft)
- approved team leave, so 3 Dec shows an overlap between Meera and Vikram
- overtime history
- **8 live pending approvals**, routed through the real chain:

| Request | Waiting on |
|---|---|
| Arjun's earned leave (22–24 Dec) | Samir |
| Vikram's missed punch | Samir |
| Arjun's learning claim | Samir |
| Priya's relocation advance | Samir |
| Priya's sick leave (escalated after its SLA passed) | Rahul |
| Dev's overtime | Rahul |
| Aditya's travel claim | Finance |
| Farah's meals claim | Aditya |

Separately, a 30 Nov casual-leave request from Arjun, made through the app, is also in Samir's inbox; it was left untouched.

**Approval outcomes** (applied in the same transaction as the final decision, in `src/server/services/approval-outcomes.ts`):

| Request | On approval | On rejection |
|---|---|---|
| Leave | Marked approved; days deducted in the ledger | Marked rejected; balance untouched |
| Leave, partially approved | Only the chosen dates are deducted; with several partial approvers, only dates every one of them accepted | — |
| Regularization | That day's attendance is created or corrected from the requested IST times (work from home defaults to 09:00–18:00) | Marked rejected |
| Claim | Approved, ready for payroll | Rejected |
| Loan or advance | Active, with an EMI of amount ÷ tenure | Rejected |
| Overtime | Approved, ready for payroll | Rejected |

Other rules:
- Rejection requires remarks.
- Nobody can decide their own request.
- Override is allowed for HR Admin and Super Admin, and for the requester's department head on an escalated step.

**Endpoints:** all of section 3.4 is built, plus `GET /api/me/overtime`. Approvers are anyone with time-approval or payroll-approval rights; the engine then checks they are the assigned approver.

**Verification on `nevonai_hrms` (read-only, as you chose):** 40 of 40 checks pass. They covered:
- each approver's inbox:
  - Samir has 8 items, including Arjun's own request
  - Rahul has the escalated sick leave and Dev's overtime
  - Sneha sees the claim at the Finance step
  - Karan has none
  - an employee is refused
- refusals that happen before anything is written: an employee deciding, a manager deciding someone else's request, a reject without remarks, a partial covering every day or a date outside the request, a manager attempting an override, and invalid months or impossible dates
- the leave calendar's overlap and holiday markers, and scoping to Karan's team
- roster week, night-shift pattern, approved leave on the roster, and published or draft state
- shifts; overtime totals and scoping
- team attendance by day, weekends, and department scope for the HR Executive
- the regularization report, alerts, office locations and leave types

**Not yet exercised on the database:** approving, rejecting and partially approving, along with their outcomes. Also not exercised: roster save and publish, shift, location and leave-type edits, balance adjustments, overtime logging, and CSV import. The outcomes are covered by 10 unit tests against an in-memory transaction (35 unit tests in total). **Suggested:** try a few decisions yourself in the UI, signed in as Samir (`demo@nevonai.example`). For example, approve Arjun's 22–24 Dec leave, then check that his balance drops by 3.

**UI:** these pages now run on the API:
- Approvals: queues, type filter, approve, reject with remarks, partial approval by date, override when escalated, and a receipt link for claims.
- Leave calendar: month navigation, overlap warning, balance adjustment.
- Shifts & roster: editable grid, save, publish, shift editor.
- Overtime: approve, and reject with remarks.
- Attendance reports: team day view, regularization report with chart, alerts, CSV import, office locations, leave types.

The sidebar badge now shows real pending counts, and the bell shows real notifications. Employees log overtime from their Attendance page.

**Also found:** an open clock-in by Samir today at 16:42 IST, 8.8 km outside Bengaluru HQ, made through the app. It shows in Alerts as an outside-geofence check-in and was left untouched.

**Known limits and follow-ups**
- Holiday editing is Company workstream; the calendar reads holidays only.
- The night shift is defined as 22:00–07:00, but attendance is grouped by the clock-in's IST date. Late-arrival flags against shift grace times are not computed yet.
- Overtime pay rates and payout belong to the Payroll workstream (`paidInPeriod` is the hook).

### 7.4 Phase 1 · Workforce — progress detail

**Database:** migration `20261127125300_phase1_workforce` adds:
- employment-status history
- onboarding and offboarding templates, checklists and tasks
- the asset register with assignment history
- probation and exit dates on employees, and a review note on documents

The seed (`prisma/seed-workforce.ts`, idempotent) adds:
- two standard templates
- Rhea's and Kabir's onboarding, and Farah's exit checklist
- probation end dates for everyone; Farah's notice (last day 31 Dec) with history
- 9 assets: 6 allocated, Farah's laptop and ID card due back, 1 in stock

**Endpoints:** all of section 3.3, plus:
- `GET /api/employee-documents` (the review queue)
- `GET`/`PATCH /api/profile-changes` (HR review of self-service changes)
- `GET /api/employees/{id}/status` (history)
- `GET /api/assets/{id}` (history)

The rules they enforce:

| Area | Behaviour |
|---|---|
| Visibility | Every list follows the role's data scope. Salary, bank and statutory values are masked unless the role has field access; people always see their own record |
| Sensitive fields | Writing or approving a sensitive field needs access to see it |
| Org structure | Department and designation changes need organization-wide scope |
| Reassigning a manager | Loops are refused, and pending approval steps move to the new manager |
| Serving notice | Starts offboarding from the template and marks held assets "return due" |
| Exit | Disables the login and ends sessions; refused while the person has direct reports or heads a department |
| Profile change approval | Applies the new value, and is refused if the record changed since the request |
| CSV export | Masked for the role, safe against spreadsheet formula injection, and audited |

**Verification on `nevonai_hrms` (read-only, as you chose):** 55 of 55 checks pass. They covered:
- scope by role:
  - Super Admin sees all 16
  - HR Executive sees People Operations
  - Department Head sees Engineering, including sub-departments
  - Reporting Manager sees self and team
  - an employee is refused
- masking: colleagues masked for the HR Executive, her own record unmasked; pay bands masked or visible by role
- lookup by employee code, out-of-scope gives 404, status history
- CSV contents and masking
- departments and headcount, org tree and structure, and the routing preview (short and long leave)
- checklists, including department scoping; the asset register and team scoping; the review queues
- requests refused before anything was written:
  - a reporting loop, and reporting to oneself
  - a manager reassigning, and an HR Executive setting salary or changing departments
  - exiting someone with direct reports
  - notice without a last day
  - deactivating a department or designation still in use
  - a designation from another department, a duplicate email, and an employee creating employees
  - allocating an asset that's out of stock, or returning one in stock
  - a second exit checklist, and invalid filters

Data was confirmed unchanged afterwards. Viewing sensitive fields and exporting each write an audit entry, by design.

**Bugs found and fixed during the work:**
1. The employee lookup could build an empty filter for a non-UUID id, so a code lookup could have returned the wrong person. It was fixed before use, and the check "unknown code → 404" covers it.
2. The checklist list hid every checklist linked to an employee for organization-wide roles. An empty filter on an optional relation is not "any"; it's now explicit. Found by the checks.

**Not yet exercised on the database:** creating or editing employees, status changes, reassignment, department, designation and template edits, checklist ticks, asset allocate and return, document and profile-change reviews, and access-request approval. **Suggested try:** as Samir, drag Priya Menon onto Rahul Verma on the Employee tree. Her escalated sick leave already sits with Rahul; try someone with requests waiting on Samir, such as Vikram, to see them move.

**UI:** the Employees, Departments, Designations, Employee tree, Onboarding & exit and Assets pages now run on the API. The Employees page has tabs for the master list, document review, profile changes and access requests. The employee drawer has five sections: details, bank and statutory, documents, status and history, and the approval routing preview. Development invite links are shown in a dialog until email is built (Phase 4).

**Known limits and follow-ups**
- Exiting someone doesn't yet create their full & final settlement (Payroll workstream).
- Bulk import of employees from a spreadsheet isn't built.
- The "Organizations" directory page (Company workstream) still reads sample data.

### 7.5 Phase 1 · Company — progress detail

**Database:** migration `20261127165040_phase1_company` adds:
- `company_profile`: one row with the legal name, address, PAN, TAN, PF establishment code, ESI employer code and financial-year start
- `employees.showBirthday` (default on): whether colleagues see the person's birthday

The seed (`prisma/seed-company.ts`, idempotent) adds the company profile and 12 holidays: company-wide ones for 2027, regional ones (Bengaluru, Pune, Mumbai) and optional ones. **The 2027 dates are illustrative; HR should confirm the official list.** All seeded dates are in the future, so published payslips and existing leave are unaffected.

**Endpoints:**

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/directory?search&department&location&page` | `company.view` | Name, code, designation, department, location, work email, manager. Exited people and sensitive fields are never returned. 24 per page |
| GET | `/api/birthdays?upcoming=30` | `company.view` | Day and month only (the year of birth is never sent). Opt-outs and exited people are left out. 29 Feb falls on 28 Feb outside leap years |
| GET | `/api/holidays?year&location` | `company.view` | Company-wide plus the location's holidays |
| POST, PATCH, DELETE | `/api/holidays`, `/{id}` | `time.edit` / `time.delete` **with organization-wide scope** | HR Admin and Super Admin. Department-scoped roles are refused |
| GET / PATCH | `/api/company` | signed in / `admin.edit` | PATCH is Super Admin only by default |
| PATCH | `/api/me/preferences` | own record | `showBirthday` |

**Holiday rules:**
- Past holidays can't be added, edited or removed: they've already been used in attendance, leave and pay.
- A date can hold only one holiday per location (company-wide counts as its own list). Postgres treats blank locations as distinct, so this is checked in code.
- The location must be one in use by current employees.
- Optional holidays aren't days off: they no longer count in leave day calculations, payslip working days or the dashboard's "next holiday". Before this change no optional holidays existed, so nothing already calculated moves.
- The dashboard's "next holiday" now follows the employee's location.
- Adding or removing a holiday reports how many pending or approved leave requests span that date. Their day counts were worked out before the change and are **not** recalculated automatically (see follow-ups).

**Payslips:** the header (legal name, address) and the PF number now come from the company profile. The constants file is only a fallback until a profile is saved.

**UI:**
- **Organizations:** the directory runs on the API with search, department and location filters, and paging. Beside it is a 30-day birthday list.
- **Holiday calendar:** month view (days off filled, optional holidays outlined), the year's list with location chips, a location filter, and add / edit / remove for organization-wide editors.
- **My profile:** a Privacy card with "Show my birthday to colleagues".
- **Admin → Settings → Company:** the profile form saves to the API. Roles without Administration edit see it read-only.

**Verification on `nevonai_hrms` (read-only):** 40 of 40 checks pass. They covered:
- directory: visibility, no sensitive fields, search by name and code, location and department filters (including sub-departments), invalid filters, and the Auditor (who has no employee record)
- birthdays: no year of birth, sorting, window cap; the dashboard still works
- holidays: listing, location filtering, invalid year
- refused, with nothing written:
  - an employee, an HR Executive or a Department Head adding a holiday, and an HR Executive deleting one
  - a past date, a duplicate date, an unknown location, an impossible date
  - editing or deleting a past holiday, and an unknown id
  - HR Admin editing the company profile; an invalid PIN, financial year or PAN
  - an invalid preference body, and preferences for a user with no employee record
- payslips use the stored company profile
- holidays, the company profile and the birthday preference confirmed unchanged afterwards

Unit tests: `nextBirthday` (including 29 Feb). Total 45 passing.

**Not yet exercised on the database:** adding, editing and removing holidays, saving the company profile, and switching the birthday preference.

**Known limits and follow-ups**
- Leave requests already spanning a newly added or removed holiday keep their day count; HR sees the number affected. Automatic recalculation can come with Payroll's attendance lock.
- Week-off pattern, time zone and payroll country are fixed (Sat–Sun, IST, India) and shown read-only in Settings.
- Directory photos aren't stored yet; initials are shown.

### 7.6 Phase 1 · Payroll — progress detail

**Placeholder rules.** As agreed, Payroll runs on configurable placeholder rules until the client supplies theirs. They live in `statutory_configs` as versioned JSON, validated by `src/server/payroll/rules.ts`, and can be edited on Statutory compliance → Edit rules. Each version takes effect from the first of a month; runs keep the version frozen when their inputs were locked. The placeholders are:

| Rule | Placeholder value |
|---|---|
| PF | 12% employee + 12% employer of earned Basic, capped at a ₹15,000 wage |
| ESI | 0.75% + 3.25% when monthly gross ≤ ₹21,000; employer ESI then comes out of CTC |
| Professional tax | By the office's state: Karnataka ₹200 from ₹25,000; Maharashtra ₹175 / ₹200 (₹300 in February); West Bengal slabs; Delhi none |
| TDS | New regime: standard deduction ₹75,000, slabs 0–5–10–15–20–25–30%, no tax up to ₹12 lakh taxable, 4% cess. Projected from the month's taxable pay × 12; no declarations or year-to-date yet |
| Gratuity | 15/26 × Basic × years (six months or more rounds up), after 5 years, capped at ₹20 lakh |
| Overtime | 2 × Basic ÷ (26 × 8) per hour |
| Loss of pay | Day rate = monthly pay ÷ working days in the month (configurable: calendar days or 30) |
| Leave encashment | EL, up to 30 days, at Basic ÷ 26 |

Due dates for filings are placeholders too: PF and ESI on the 15th, TDS on the 7th, PT on the 20th of the following month.

**Database:** migration `20261127170339_phase1_payroll` adds:
- `statutory_configs`, `salary_structures` and `employee_compensation` (history by effective date)
- `payroll_runs` and `payroll_run_lines`
- `loan_instalments` and `statutory_filings`
- `settlements` and `settlement_clearances`
- `claims.paidInPeriod`

The seed (`prisma/seed-payroll.ts`, idempotent) adds:
- the placeholder rules (effective April 2026)
- three structures: Standard L1–L4, Leadership L5+ with LTA, and Sales with conveyance
- opening compensation for all 16 employees
- September and October filings marked as filed, totalled from the published payslips
- Farah's draft full & final

No payroll run is seeded; November is run from the Payroll run page.

**Engine** (`src/server/payroll/engine.ts`, pure, 14 unit tests):
- CTC breakup: CTC = gross + employer PF (+ employer ESI); the balancing component takes the rest.
- Pro-rated pay for loss of pay and part months, then PF, ESI, PT and TDS, overtime, reimbursements and loan EMIs.
- Every line reconciles: gross − contributions − deductions = net.
- Full & final: final-month salary, leave encashment, gratuity, loan recovery and final-month PF.

**The monthly run** — Lock inputs → Compute → Review → Approve → Disburse, then Publish payslips:

| Step | What happens |
|---|---|
| Open | One run per month, in order; current or next month only |
| Lock | Freezes, per employee: CTC and structure, working days (weekdays less their location's holidays), days outside employment (joiners and leavers), **loss of pay** (past working days with no attendance and no approved leave), approved unpaid overtime, approved unpaid claims, and active loan EMIs. Days with pending leave or regularization aren't cut; they're flagged. Refused while anyone lacks a compensation record |
| Compute | Builds the register; can be repeated. Variances flag joiners, leavers, loss of pay, pending days, overtime, claims, loan EMIs, salary revisions, and any change in net pay against the previous disbursed run |
| Review | Marks the register reviewed |
| Approve | `payroll.approve`, and must be **someone other than whoever computed it** (Super Admin excepted). The bank file becomes available |
| Disburse | Marks claims paid, settles overtime, records loan instalments (closing repaid loans) and creates the month's filings |
| Publish | Writes the payslips to Me (the new payslip layout) and notifies each employee; repeating it refreshes them |
| Unlock | Before approval only; discards the register |

Each step only starts from the status before it, so a repeated request is harmless. A concurrent change is refused.

**Other endpoints:**
- Salary structures, with a check that refuses edits that couldn't pay someone already on the structure
- The CTC calculator, and compensation history and revisions. Revisions are refused for months already locked, and need salary visibility
- Statutory config versions, the filing calendar, return files (PF in ECR layout; TDS, ESI and PT as CSV), and mark-filed
- Finance views of claims and loans, including the loan schedule. Decisions use the existing approvals endpoint, so the manager → Finance chain is unchanged
- Settlements:
  - create for people serving notice, and recalculate a draft
  - four clearances (manager, IT, Finance, HR), each signed off only by its own team. IT stays blocked while the person still holds assets
  - approve, only when every clearance is done
  - a statement PDF

**Workforce link:**
- Adding an employee with a CTC creates their opening compensation on the default structure for their grade.
- Changing an existing CTC from Workforce is refused, with a pointer to Payroll, so every change has an effective date and history. The Workforce drawer shows the CTC as read-only.

**UI:** all six Payroll pages run on the API:
- **Payroll run:** stepper, totals, a register with variance chips, a payslip preview marked provisional, register CSV, bank file and publish
- **Salary structures:** a structure editor, a live CTC calculator, and an employee compensation tab with revisions and history
- **Statutory compliance:** the rules in force, the rules editor, and the filing calendar with downloads and mark-filed
- **Reimbursements and Loans:** approve or reject where it's your step, plus a schedule view
- **Full & final:** create, recalculate, clearances, approve and the statement

**Verification:**
- **November dry run** (computed in memory, nothing written), for all 16 employees:
  - Every line and the totals reconcile.
  - Working days come out at 20 because of Diwali.
  - Samir's approved leave on 12 Nov isn't treated as loss of pay.
  - Overtime (Arjun, Vikram), Samir's approved claim, and Vikram's and Nisha's loan EMIs are picked up.
  - Gross ₹41,00,088; net ₹33,24,044.
- **Read-only API checks: 69/69.** They covered:
  - who can see payroll (only Super Admin, HR Admin and Payroll Officer), the rules, structures and compensation, and the calculator (including ESI for low pay)
  - refused structure, compensation and rules changes: a structure that can't pay current holders, deactivating one in use, a structure without BASIC, duplicates, a revision dated before joining, too low or with an unknown structure, rules effective in the past or mid-month, an invalid rate, and roles without rights
  - Workforce CTC edits refused
  - run creation and step refusals
  - the filings seeded, plus re-filing, a future date and a missing file
  - claims and loans totals, and a loan schedule matching its outstanding amount
  - settlement maths, the gratuity rule, IT blocked by assets held, the approve and clearance refusals, duplicates, an active employee, the statement PDF, and the employee refused
  - Me payslips unchanged
  - every list unchanged afterwards

  The checks did add audit entries for viewing compensation and downloading the statement, as designed.

**November 2026 run, done on the database and kept as demo data (37/37 checks):**
- Sneha (Payroll Officer) opened, locked, computed and reviewed the run. She was refused when she tried to approve it herself; Ananya (HR Admin) approved, disbursed and published it.
- Refused along the way: a duplicate run, approving before review, the bank file before approval, and unlocking after approval. Repeating the lock was harmless.
- Totals: gross ₹41,00,088, net ₹33,24,044, the same as the dry run. Every register line, the register CSV and the bank file reconcile to them.
- PF filing ₹57,600 (employee + employer), with a 16-line ECR file. The TDS file sums to its filing, and PT filings were created per state.
- Disbursement marked Samir's approved claim as paid in November and recovered one more instalment on each active loan; the loan schedule shows the November recovery.
- After publishing, Arjun sees his November payslip (new layout, 20 working days, overtime line, PDF) and got a notification. Re-publishing was harmless.
- The run history records who did each step. December has **not** been opened.

**Not yet exercised on the database:** structure, compensation and rules edits; claim and loan decisions from these pages; settlement clearances and approval.

**Known limits and follow-ups**
- TDS is a monthly projection: no regime choice, declarations, proofs or year-to-date; the client's rules replace it.
- Loss of pay counts whole days from attendance; there are no half days, and future days in the month are assumed worked.
- Leave requests already spanning a holiday added or removed after they were made keep their day count (see 7.5).
- Bank transfer is a generic CSV; the client's bank format is needed.
- Payslips and statements still use the built-in text PDF writer (decision #6).
- A compensation revision dated in the future updates the employee's displayed CTC only once it takes effect and is saved again; payroll itself always uses the dated history.

### Change log

| Date | Change |
|---|---|
| 27 Nov 2026 | Plan created. Phase 1 = foundation + Me, Company, Workforce, Time & leave, Payroll. |
| 27 Nov 2026 | Phase 1 started. Created database `nevonai_hrms`, applied migration `phase1_foundation` and loaded the seed. Built the foundation endpoints and wired them to sign-in, sign-out, reset and set password, request access and change password. |
| 27 Nov 2026 | Me module done: migration `phase1_me`, seed extended, 17 `/api/me/*` endpoints, and the Me pages switched from sample data to the API. 40 write checks and the read checks passed on `nevonai_hrms`; test data was removed. |
| 27 Nov 2026 | Time & leave built: migration `phase1_time`, approval outcomes and override, 21 endpoints, the Time & leave pages on the API, and a live sidebar badge and notifications. Read-only verification 40/40; 35 unit tests pass. Decision paths not yet exercised on the database (read-only checks only, as you chose). |
| 27 Nov 2026 | Workforce built: migration `phase1_workforce`, 27 route files covering the employee master, org structure, tree reassignment, lifecycle, assets and HR review queues, the six Workforce pages on the API, and seed data. Read-only verification 55/55 after fixing a checklist-scope bug; a lookup bug was fixed before use. |
| 27 Nov 2026 | Payslip redesigned to the client's sample layout: employee details grid, salary days, earnings beside contributions (B) and taxes & deductions (C), net pay in words (Indian system). One document model (`src/lib/payslip.ts`) feeds the web view, the PDF and the payroll preview (marked provisional). No schema or data change; employer details are placeholders in `src/constants/company.ts` until the Company workstream. The NevonAI logo (`public/images/nevon-watermark.png`, a single-tint copy of the logo) is a diagonal watermark on the web view and the PDF. |
| 27 Nov 2026 | Company built: migration `phase1_company` (company profile, birthday opt-out), directory, birthdays, holiday lists with HR editing per location, Admin company settings on the API, payslip header from the profile. Optional holidays no longer count as days off in leave and pay. Read-only verification 40/40. |
| 27 Nov 2026 | Payroll built on configurable placeholder rules: migration `phase1_payroll`, the calculation engine, the monthly run (lock → publish), structures and compensation history, statutory config and filings, finance views of claims and loans, full & final with clearances, and the six Payroll pages on the API. Workforce CTC edits now go through Payroll. November dry run reconciles; read-only checks 69/69. |
| 28 Nov 2026 | Demo people removed from `nevonai_hrms` with `prisma/clear-demo.ts`: the 16 sample employees, 9 demo logins and all their activity (attendance, leave, payslips, payroll runs and filings, claims, loans, assets, approvals, notifications, audit log). Setup kept. Gaurav Anand (`gaurav.anand@nevonai.com`) is the Super Admin, NV-001. New employees' logins now get an admin-set password instead of an invite link. The access-request domain is now `nevonai.com`. `prisma db seed` needs `--demo`. Phases 2–4 hidden in the UI for the Phase 1 deployment. |
| 27 Nov 2026 | November 2026 payroll run done end to end on `nevonai_hrms` and kept as demo data: 16 payslips published, Samir's claim paid, loan instalments recorded, November filings created (ready to file). 37/37 checks. |

---

## 8. Decisions (Phase 1)

| # | Decision | Status |
|---|---|---|
| 1 | Session handling | **Decided:** HttpOnly session cookie, with sessions in the database (12 hours idle, 7 days maximum) and the token stored as an HMAC. |
| 2 | ORM and migrations | **Decided:** Prisma 7.10 with the PostgreSQL adapter. |
| 3 | Database credentials | **Decided:** the `nevonai_hrms_app` login owns `nevonai_hrms`; credentials live in the git-ignored `.env`. |
| 4 | File storage | **Development:** local disk (`FILE_STORAGE_DIR`, git-ignored). **Open:** production storage. |
| 5 | Scheduler for SLA escalation and month-end jobs | **Built:** `POST /api/jobs/escalations`, protected by `JOB_SECRET`. **Open:** which scheduler calls it. |
| 6 | PDF generation (payslips, F&F statement, org chart) | **Open:** the payslip and the F&F statement use the built-in text PDF writer, which covers Phase 1. A full renderer is needed only for richer documents. |
| 7 | Statutory rules for payroll | **Open:** the client must supply state rules (PT slabs, ESI and PF applicability) before payroll work begins. |
