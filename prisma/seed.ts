/**
 * Demo seed for nevonai_hrms: setup plus 16 sample employees, 9 demo logins and their activity. Idempotent.
 *   npx prisma db seed -- --demo               roles, org, workflows, setup data and demo people
 *   npx prisma db seed -- --demo --reset-rbac  also resets every role's permissions to the defaults
 * For a real database, seed with --demo and then run `npx tsx prisma/clear-demo.ts`: it keeps the setup,
 * removes the demo people and their data, and creates the first Super Admin.
 * Reads the same constants the UI uses, so the database and the demo screens agree.
 * Demo users share one password, so this refuses to run when NODE_ENV=production.
 */
import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { departments, designations, employees } from '../src/constants/hrms-data';
import { defaultFieldAccess, defaultMatrix, roles } from '../src/constants/rbac';
import { ARGON2_OPTIONS } from '../src/server/auth/password';
import { Prisma, PrismaClient } from '../src/server/db/generated/client';
import type { LevelSpec } from '../src/server/services/approval-chain';
import type { Role } from '../src/types/rbac';
import { seedMe } from './seed-me';
import { seedTime } from './seed-time';
import { seedWorkforce } from './seed-workforce';
import { seedCompany } from './seed-company';
import { seedPayroll } from './seed-payroll';

if (!process.argv.includes('--demo')) {
  console.error('This seed adds demo people and logins. Run `npx prisma db seed -- --demo` if that is what you want.');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo users into a production database.');
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const resetRbac = process.argv.includes('--reset-rbac');
const DEMO_PASSWORD = 'NevonDemo26!';

const ROLE_KEYS: Record<Role, string> = {
  'Super Admin': 'SUPER_ADMIN', 'HR Admin': 'HR_ADMIN', 'HR Executive': 'HR_EXECUTIVE', 'Department Head': 'DEPARTMENT_HEAD',
  'Reporting Manager': 'REPORTING_MANAGER', 'Finance/Payroll Officer': 'PAYROLL_OFFICER', 'Employee (ESS)': 'EMPLOYEE', Recruiter: 'RECRUITER', Auditor: 'AUDITOR',
};

const DEMO_USERS: { email: string; role: Role; employee: string | null }[] = [
  { email: 'demo@nevonai.example', role: 'Super Admin', employee: 'NV-001' },
  { email: 'ananya.rao@nevonai.example', role: 'HR Admin', employee: 'NV-012' },
  { email: 'nisha.sharma@nevonai.example', role: 'HR Executive', employee: 'NV-018' },
  { email: 'rahul.verma@nevonai.example', role: 'Department Head', employee: 'NV-011' },
  { email: 'karan.malhotra@nevonai.example', role: 'Reporting Manager', employee: 'NV-013' },
  { email: 'sneha.pillai@nevonai.example', role: 'Finance/Payroll Officer', employee: 'NV-020' },
  { email: 'arjun.mehta@nevonai.example', role: 'Employee (ESS)', employee: 'NV-014' },
  { email: 'ishita.bose@nevonai.example', role: 'Recruiter', employee: 'NV-022' },
  { email: 'auditor@nevonai.example', role: 'Auditor', employee: null },
];

/** Default approval chains (SOW §2.2 and the Approval workflows screen). */
const WORKFLOWS: { key: string; name: string; trigger: string; slaHours: number; escalate: boolean; levels: LevelSpec[] }[] = [
  { key: 'leave', name: 'Leave', trigger: 'Employee applies leave', slaHours: 24, escalate: true,
    levels: [{ type: 'reporting_manager' }, { type: 'department_head', when: { minDays: 4 } }, { type: 'role', roleKey: 'HR_EXECUTIVE', label: 'HR' }] },
  { key: 'regularization', name: 'Attendance regularization', trigger: 'Missed punch, wrong in/out, WFH', slaHours: 48, escalate: true,
    levels: [{ type: 'reporting_manager' }, { type: 'role', roleKey: 'HR_EXECUTIVE', label: 'HR sign-off' }] },
  { key: 'overtime', name: 'Overtime', trigger: 'Overtime logged', slaHours: 48, escalate: true, levels: [{ type: 'reporting_manager' }] },
  { key: 'expense', name: 'Expense claim', trigger: 'Claim submitted', slaHours: 72, escalate: true,
    levels: [{ type: 'reporting_manager' }, { type: 'role', roleKey: 'PAYROLL_OFFICER', label: 'Finance', when: { minAmount: 10000 } }] },
  { key: 'loan', name: 'Loan / advance', trigger: 'Request submitted', slaHours: 96, escalate: false,
    levels: [{ type: 'reporting_manager' }, { type: 'role', roleKey: 'HR_ADMIN', label: 'HR Admin' }, { type: 'role', roleKey: 'PAYROLL_OFFICER', label: 'Finance' }] },
  { key: 'requisition', name: 'Job requisition', trigger: 'Requisition raised', slaHours: 72, escalate: false,
    levels: [{ type: 'department_head' }, { type: 'role', roleKey: 'HR_ADMIN', label: 'HR Admin' }, { type: 'role', roleKey: 'PAYROLL_OFFICER', label: 'Finance' }] },
];

/** "₹30L – ₹42L" / "₹80L – ₹1.2Cr" → rupee amounts. */
function payBand(band: string) {
  const amounts = [...band.matchAll(/₹([\d.]+)(L|Cr)/g)].map(m => new Prisma.Decimal(Number(m[1]) * (m[2] === 'Cr' ? 10_000_000 : 100_000)));
  return { payBandMin: amounts[0] ?? null, payBandMax: amounts[1] ?? null };
}
const subCode = (code: string, name: string) => `${code}-${name.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase()}`;
const STATUS = { Active: 'ACTIVE', Probation: 'PROBATION', 'Notice period': 'NOTICE_PERIOD' } as const;

async function seedRoles() {
  for (const { role, summary } of roles) {
    const key = ROLE_KEYS[role];
    const existing = await db.role.findUnique({ where: { key } });
    const saved = await db.role.upsert({ where: { key }, create: { key, name: role, description: summary }, update: { name: role, description: summary } });
    if (existing && !resetRbac) continue; // keep permissions an admin may have customised
    await db.rolePermission.deleteMany({ where: { roleId: saved.id } });
    await db.rolePermission.createMany({
      data: Object.entries(defaultMatrix[role]).map(([module, grant]) => ({ roleId: saved.id, module: module as never, actions: grant!.actions, scope: grant!.scope })),
    });
    for (const [field, visible] of Object.entries(defaultFieldAccess[role])) {
      await db.roleFieldAccess.upsert({ where: { roleId_field: { roleId: saved.id, field: field as never } }, create: { roleId: saved.id, field: field as never, visible }, update: { visible } });
    }
  }
  console.log(`✓ ${roles.length} roles${resetRbac ? ' (permissions reset to defaults)' : ''}`);
}

async function seedOrg() {
  const deptIds = new Map<string, string>(); // "Engineering" and "Engineering/Platform" → id
  for (const d of departments) {
    const top = await db.department.upsert({
      where: { code: d.code },
      create: { code: d.code, name: d.name, costCenter: d.costCenter, plannedHeadcount: d.budget },
      update: { name: d.name, costCenter: d.costCenter, plannedHeadcount: d.budget },
    });
    deptIds.set(d.name, top.id);
    for (const sub of d.subs) {
      const code = subCode(d.code, sub);
      const child = await db.department.upsert({ where: { code }, create: { code, name: sub, parentId: top.id, costCenter: d.costCenter }, update: { name: sub, parentId: top.id } });
      deptIds.set(`${d.name}/${sub}`, child.id);
    }
  }
  const designationIds = new Map<string, string>();
  for (const des of designations) {
    const departmentId = deptIds.get(des.dept)!;
    const row = await db.designation.upsert({
      where: { departmentId_title: { departmentId, title: des.title } },
      create: { departmentId, title: des.title, grade: des.grade, eligibility: des.eligibility, ...payBand(des.band) },
      update: { grade: des.grade, eligibility: des.eligibility, ...payBand(des.band) },
    });
    designationIds.set(des.title, row.id);
  }
  const employeeIds = new Map<string, string>();
  for (const e of employees) {
    const [firstName, ...rest] = e.name.split(' ');
    const last4 = e.bank.slice(-4);
    const data = {
      firstName, lastName: rest.join(' '), workEmail: e.email, phone: e.phone, location: e.location,
      departmentId: deptIds.get(`${e.dept}/${e.subDept}`) ?? deptIds.get(e.dept)!, designationId: designationIds.get(e.post)!,
      dateOfJoining: new Date(e.joined + 'T00:00:00Z'), status: STATUS[e.status],
      annualCtc: new Prisma.Decimal(e.ctc), bankAccount: `5010000${last4}${last4.slice(0, 2)}`, bankIfsc: 'HDFC0001234', pan: e.pan, uan: e.uan,
    };
    const row = await db.employee.upsert({ where: { code: e.id }, create: { code: e.id, ...data }, update: data });
    employeeIds.set(e.id, row.id);
  }
  // Reporting lines and department heads need every employee to exist first.
  for (const e of employees) await db.employee.update({ where: { code: e.id }, data: { managerId: e.managerId ? employeeIds.get(e.managerId)! : null } });
  for (const d of departments) await db.department.update({ where: { code: d.code }, data: { headId: employeeIds.get(d.head) ?? null } });
  console.log(`✓ ${departments.length} departments (+${departments.reduce((n, d) => n + d.subs.length, 0)} sub-departments), ${designations.length} designations, ${employees.length} employees`);
  return employeeIds;
}

async function seedWorkflows() {
  for (const w of WORKFLOWS) {
    const levels = w.levels as unknown as Prisma.InputJsonValue;
    await db.approvalWorkflow.upsert({ where: { key: w.key }, create: { ...w, levels }, update: resetRbac ? { ...w, levels } : { name: w.name, trigger: w.trigger } });
  }
  console.log(`✓ ${WORKFLOWS.length} approval workflows`);
}

async function seedUsers(employeeIds: Map<string, string>) {
  const passwordHash = await hash(DEMO_PASSWORD, ARGON2_OPTIONS);
  for (const u of DEMO_USERS) {
    const role = await db.role.findUniqueOrThrow({ where: { key: ROLE_KEYS[u.role] } });
    const employeeId = u.employee ? employeeIds.get(u.employee)! : null;
    await db.user.upsert({
      where: { email: u.email },
      create: { email: u.email, passwordHash, roleId: role.id, employeeId, passwordChangedAt: new Date() },
      update: { roleId: role.id, employeeId, status: 'ACTIVE', failedLogins: 0, lockedUntil: null },
    });
  }
  console.log(`✓ ${DEMO_USERS.length} demo users, one per role (password: ${DEMO_PASSWORD})`);
}

async function main() {
  try {
    await seedRoles();
    const employeeIds = await seedOrg();
    await seedWorkflows();
    await seedUsers(employeeIds);
    await seedMe(db, employeeIds);
    await seedTime(db, employeeIds);
    await seedWorkforce(db, employeeIds);
    await seedCompany(db);
    await seedPayroll(db);
    console.log('Seed complete.');
  } finally {
    await db.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
