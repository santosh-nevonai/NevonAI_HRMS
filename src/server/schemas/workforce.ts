import { z } from 'zod';
import { isoDay } from './time';

/* Request bodies for the Workforce routes. */

const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number');
const name = z.string().trim().min(1).max(80);
const sensitive = {
  annualCtc: z.number().min(0).max(1_000_000_000),
  bankAccount: z.string().trim().regex(/^[0-9]{9,18}$/, 'Bank account numbers are 9–18 digits'),
  bankIfsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code'),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter a valid PAN'),
  uan: z.string().trim().regex(/^[0-9]{12}$/, 'UAN is 12 digits'),
};

export const employeeCreateBody = z.object({
  firstName: name, lastName: name, workEmail: z.email().max(254), phone: phone.optional(), location: z.string().trim().max(80).optional(),
  dateOfJoining: isoDay, dateOfBirth: isoDay.optional(), departmentId: z.uuid(), designationId: z.uuid(), managerId: z.uuid(),
  annualCtc: sensitive.annualCtc.optional(), bankAccount: sensitive.bankAccount.optional(), bankIfsc: sensitive.bankIfsc.optional(), pan: sensitive.pan.optional(), uan: sensitive.uan.optional(),
  createLogin: z.boolean().optional(), roleKey: z.string().max(40).optional(), password: z.string().max(200).optional(), startOnboarding: z.boolean().optional(),
});

export const employeePatchBody = z.object({
  firstName: name, lastName: name, workEmail: z.email().max(254), phone, location: z.string().trim().max(80), dateOfJoining: isoDay, dateOfBirth: isoDay,
  departmentId: z.uuid(), designationId: z.uuid(), probationEndsOn: isoDay, esiNumber: z.string().trim().regex(/^[0-9]{10,17}$/, 'ESI numbers are 10–17 digits'), ...sensitive,
}).partial();

export const statusBody = z.object({
  status: z.enum(['ACTIVE', 'NOTICE_PERIOD', 'EXITED']), effectiveDate: isoDay.optional(), lastWorkingDay: isoDay.optional(), reason: z.string().trim().min(3).max(300),
});

export const departmentBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9-]{1,19}$/, 'Use 2–20 letters, digits or dashes'), name: z.string().trim().min(2).max(120),
  parentId: z.uuid().nullable().optional(), headId: z.uuid().nullable().optional(), costCenter: z.string().trim().max(40).nullable().optional(), plannedHeadcount: z.number().int().min(0).max(100_000).nullable().optional(),
});

export const designationBody = z.object({
  title: z.string().trim().min(2).max(120), departmentId: z.uuid(), grade: z.string().trim().min(1).max(10),
  payBandMin: z.number().min(0).nullable().optional(), payBandMax: z.number().min(0).nullable().optional(), eligibility: z.string().trim().max(500).optional(),
});

export const reviewBody = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(300).optional() });
export const documentReviewBody = z.object({ decision: z.enum(['verify', 'reject']), note: z.string().trim().max(300).optional() });

const templateTask = z.object({ label: z.string().trim().min(2).max(200), owner: z.string().trim().min(2).max(60) });
export const templateBody = z.object({ kind: z.enum(['ONBOARDING', 'OFFBOARDING']), name: z.string().trim().min(2).max(120), tasks: z.array(templateTask).min(1).max(50), isActive: z.boolean().optional() });
export const checklistBody = z.object({
  kind: z.enum(['ONBOARDING', 'OFFBOARDING']), templateId: z.uuid(), employeeId: z.uuid().optional(), personName: z.string().trim().max(120).optional(), title: z.string().trim().max(160).optional(), keyDate: isoDay,
});

export const assetBody = z.object({
  tag: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,30}$/, 'Use 3–30 letters, digits or dashes').optional(),
  type: z.string().trim().min(2).max(40), model: z.string().trim().min(2).max(120), serialNo: z.string().trim().max(80).nullable().optional(),
  condition: z.string().trim().max(40).optional(), notes: z.string().trim().max(300).optional(), retired: z.boolean().optional(),
});
