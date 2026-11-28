/**
 * Removes the demo people (prisma/seed.ts) and everything they did, keeps the setup, and creates the first Super Admin.
 *
 *   npx tsx prisma/clear-demo.ts --dry-run   show what would be deleted; change nothing
 *   npx tsx prisma/clear-demo.ts             delete and create the Super Admin
 *
 * Kept: roles and permissions, approval workflows, departments, designations, leave types, shifts, holidays,
 * office locations, company profile, payroll rules, salary structures and onboarding/exit templates.
 * Deleted: employees, logins, sessions, attendance, leave, payslips, payroll runs and filings, claims, loans,
 * settlements, compensation, documents, checklists, assets, approvals, notifications, access requests,
 * the audit log and uploaded files.
 *
 * Super Admin: SUPER_ADMIN_EMAIL / SUPER_ADMIN_FIRST_NAME / SUPER_ADMIN_LAST_NAME override the defaults below.
 * SUPER_ADMIN_PASSWORD sets the password; without it a random one is generated and printed once.
 *
 * Safety: refuses to run if any employee or login is not a demo one (@nevonai.example), so it can't wipe real people.
 */
import 'dotenv/config';
import { randomInt } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword, passwordProblems } from '../src/server/auth/password';
import { PrismaClient } from '../src/server/db/generated/client';

const DEMO_DOMAIN = '@nevonai.example';
const admin = {
  email: (process.env.SUPER_ADMIN_EMAIL ?? 'gaurav.anand@nevonai.com').trim().toLowerCase(),
  firstName: process.env.SUPER_ADMIN_FIRST_NAME ?? 'Gaurav',
  lastName: process.env.SUPER_ADMIN_LAST_NAME ?? 'Anand',
  // Placement until HR edits it in Workforce.
  department: 'Leadership',
  designation: 'Chief Executive Officer',
};
const dryRun = process.argv.includes('--dry-run');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

function generatePassword() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const all = letters + '23456789';
  for (;;) {
    const p = Array.from({ length: 16 }, () => all[randomInt(all.length)]).join('');
    if (/[A-Za-z]/.test(p) && /\d/.test(p)) return p;
  }
}

/** IST calendar date as a UTC-midnight Date, matching how business dates are stored. */
function todayIst() {
  const ist = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return new Date(ist + 'T00:00:00Z');
}

async function main() {
  const realEmployees = await db.employee.findMany({ where: { NOT: { workEmail: { endsWith: DEMO_DOMAIN } } }, select: { workEmail: true } });
  const realUsers = await db.user.findMany({ where: { NOT: { email: { endsWith: DEMO_DOMAIN } } }, select: { email: true } });
  if (realEmployees.length || realUsers.length) {
    console.error('Refusing to run: these are not demo records, so this database already has real people:');
    for (const e of [...realEmployees.map(e => e.workEmail), ...realUsers.map(u => u.email)]) console.error('  ' + e);
    process.exit(1);
  }

  const department = await db.department.findFirst({ where: { name: admin.department, parentId: null } });
  const designation = department && await db.designation.findFirst({ where: { departmentId: department.id, title: admin.designation } });
  const role = await db.role.findUnique({ where: { key: 'SUPER_ADMIN' } });
  if (!department || !designation || !role) throw new Error(`Missing ${!role ? 'the SUPER_ADMIN role' : `${admin.department} / ${admin.designation}`}; run the seed first.`);

  const counts = {
    employees: await db.employee.count(), logins: await db.user.count(), attendance: await db.attendanceRecord.count(),
    leaveRequests: await db.leaveRequest.count(), payslips: await db.payslip.count(), payrollRuns: await db.payrollRun.count(),
    claims: await db.claim.count(), loans: await db.loan.count(), assets: await db.asset.count(), approvals: await db.approvalRequest.count(),
    auditEntries: await db.auditLog.count(), files: await db.fileObject.count(),
  };
  console.log('Demo data found:', counts);
  if (dryRun) { console.log('Dry run: nothing changed.'); return; }

  const password = process.env.SUPER_ADMIN_PASSWORD ?? generatePassword();
  const problems = passwordProblems(password);
  if (problems.length) throw new Error(`SUPER_ADMIN_PASSWORD needs ${problems.join(' and ')}.`);
  const passwordHash = await hashPassword(password);

  await db.$transaction(async tx => {
    // Children first, so no foreign key is left pointing at a deleted row.
    await tx.session.deleteMany(); await tx.passwordReset.deleteMany(); await tx.notification.deleteMany(); await tx.accessRequest.deleteMany();
    await tx.approvalStep.deleteMany(); await tx.approvalRequest.deleteMany();
    await tx.payrollRunLine.deleteMany(); await tx.loanInstalment.deleteMany(); await tx.statutoryFiling.deleteMany(); await tx.payrollRun.deleteMany();
    await tx.settlementClearance.deleteMany(); await tx.settlement.deleteMany(); await tx.employeeCompensation.deleteMany();
    await tx.claim.deleteMany(); await tx.loan.deleteMany(); await tx.payslip.deleteMany();
    await tx.leaveLedgerEntry.deleteMany(); await tx.leaveRequest.deleteMany(); await tx.regularization.deleteMany();
    await tx.attendanceRecord.deleteMany(); await tx.overtimeEntry.deleteMany(); await tx.rosterEntry.deleteMany();
    await tx.employeeDocument.deleteMany(); await tx.profileChangeRequest.deleteMany(); await tx.employeeStatusChange.deleteMany();
    await tx.lifecycleTask.deleteMany(); await tx.lifecycleChecklist.deleteMany(); await tx.assetAssignment.deleteMany(); await tx.asset.deleteMany();
    await tx.fileObject.deleteMany(); await tx.auditLog.deleteMany();
    await tx.department.updateMany({ data: { headId: null } });
    await tx.user.deleteMany();
    await tx.employee.updateMany({ data: { managerId: null } });
    await tx.employee.deleteMany();

    const employee = await tx.employee.create({ data: {
      code: 'NV-001', firstName: admin.firstName, lastName: admin.lastName, workEmail: admin.email,
      departmentId: department.id, designationId: designation.id, dateOfJoining: todayIst(), status: 'ACTIVE',
    } });
    await tx.department.update({ where: { id: department.id }, data: { headId: employee.id } });
    await tx.user.create({ data: { email: admin.email, passwordHash, roleId: role.id, employeeId: employee.id, passwordChangedAt: new Date() } });
  }, { timeout: 120_000 });

  // Uploaded files belonged to demo people only (checked above).
  await rm(path.resolve(process.cwd(), process.env.FILE_STORAGE_DIR ?? 'storage/uploads'), { recursive: true, force: true });

  console.log(`✓ Demo people and their data removed; setup kept.`);
  console.log(`✓ Super Admin: ${admin.email} (NV-001, ${admin.designation}, head of ${admin.department})`);
  if (!process.env.SUPER_ADMIN_PASSWORD) console.log(`  Password (shown once; change it in My profile): ${password}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
