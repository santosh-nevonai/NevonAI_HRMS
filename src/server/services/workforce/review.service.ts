import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { audit } from '../audit.service';
import { fileService } from '../file.service';
import { notificationService } from '../notification.service';
import { assertEmployeeInScope, fullName, workforceScope } from './common';

/** Which sensitive-field group (if any) a self-service profile field belongs to. */
const FIELD_GROUP: Record<string, 'bank' | 'statutory' | null> = { phone: null, location: null, bankAccount: 'bank', bankIfsc: 'bank', pan: 'statutory', uan: 'statutory' };
const LABEL: Record<string, string> = { phone: 'mobile', location: 'location', bankAccount: 'bank account', bankIfsc: 'IFSC', pan: 'PAN', uan: 'UAN' };
type Changes = Record<string, { from: string | null; to: string }>;
const DOC_CATEGORIES = ['ID_PROOF', 'ADDRESS_PROOF', 'CERTIFICATE', 'CONTRACT', 'TAX', 'OTHER'] as const;

export const reviewService = {
  /** Profile change requests from employees in scope. Values in groups the reviewer can't see are masked. */
  async profileChanges(auth: AuthContext, status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING') {
    const rows = await db.profileChangeRequest.findMany({
      where: { status, employee: await workforceScope(auth) }, orderBy: { createdAt: 'asc' }, take: 200,
      include: { employee: { select: { id: true, code: true, firstName: true, lastName: true } }, reviewedBy: { select: { email: true } } },
    });
    return rows.map(r => {
      const changes = r.changes as Changes;
      const shown = Object.fromEntries(Object.entries(changes).map(([field, c]) => {
        const group = FIELD_GROUP[field];
        const visible = !group || auth.fields[group];
        return [field, visible ? { ...c, label: LABEL[field] ?? field } : { from: null, to: null, label: LABEL[field] ?? field, restricted: true }];
      }));
      const canApprove = Object.keys(changes).every(f => { const g = FIELD_GROUP[f]; return !g || auth.fields[g]; });
      return { id: r.id, employee: { id: r.employee.id, code: r.employee.code, name: fullName(r.employee) }, changes: shown, reason: r.reason, status: r.status, submittedAt: r.createdAt.toISOString(), canApprove, reviewedBy: r.reviewedBy?.email ?? null, reviewNote: r.reviewNote };
    });
  },

  /** Approve applies the new values to the employee record; refused if the record changed since the request or the reviewer can't see those fields. */
  async reviewProfileChange(auth: AuthContext, id: string, decision: 'approve' | 'reject', note: string | undefined, request: Request) {
    const r = await db.profileChangeRequest.findUnique({ where: { id }, include: { employee: true } });
    if (!r) throw notFound('Change request');
    await assertEmployeeInScope(auth, r.employeeId);
    if (r.status !== 'PENDING') throw conflict('This request has already been reviewed.');
    if (r.employeeId === auth.employee?.id) throw forbidden('You can’t review your own change request.');
    if (decision === 'reject' && !note?.trim()) throw unprocessable('Give a reason when rejecting.');
    const changes = r.changes as Changes;
    if (decision === 'approve') {
      for (const field of Object.keys(changes)) {
        const group = FIELD_GROUP[field];
        if (group && !auth.fields[group]) throw forbidden(`Your role can’t approve ${LABEL[field]} changes; ask HR Admin.`);
        const current = (r.employee as unknown as Record<string, string | null>)[field] ?? null;
        if ((current ?? '') !== (changes[field].from ?? '')) throw conflict(`The ${LABEL[field]} has changed since this request; ask the employee to submit it again.`);
      }
    }
    await db.$transaction(async tx => {
      if (decision === 'approve') {
        await tx.employee.update({ where: { id: r.employeeId }, data: Object.fromEntries(Object.entries(changes).map(([f, c]) => [f, c.to])) as Prisma.EmployeeUpdateInput });
      }
      await tx.profileChangeRequest.update({ where: { id }, data: { status: decision === 'approve' ? 'APPROVED' : 'REJECTED', reviewedById: auth.userId, reviewedAt: new Date(), reviewNote: note?.trim() || null } });
    });
    await notificationService.toEmployee(r.employeeId, { kind: 'profile.reviewed', title: `Your ${Object.keys(changes).map(f => LABEL[f] ?? f).join(', ')} change was ${decision === 'approve' ? 'approved' : 'rejected'}`, body: note ?? '', link: '/profile' });
    await audit({ auth, request, action: decision === 'approve' ? 'CHANGE_APPROVED' : 'CHANGE_REJECTED', entity: 'employee', entityId: r.employee.code, detail: { fields: Object.keys(changes), requestId: id } });
  },

  /** Documents (one employee, or all pending in scope). */
  async documents(auth: AuthContext, opts: { employeeId?: string; status?: 'PENDING' | 'VERIFIED' | 'REJECTED' }) {
    if (opts.employeeId) await assertEmployeeInScope(auth, opts.employeeId);
    const rows = await db.employeeDocument.findMany({
      where: { employee: await workforceScope(auth), ...(opts.employeeId ? { employeeId: opts.employeeId } : {}), ...(opts.status ? { status: opts.status } : {}) },
      orderBy: { createdAt: 'desc' }, take: 300,
      include: { employee: { select: { id: true, code: true, firstName: true, lastName: true } }, file: { select: { originalName: true, sizeBytes: true, mimeType: true } }, verifiedBy: { select: { email: true } } },
    });
    return rows.map(d => ({ id: d.id, title: d.title, category: d.category, status: d.status, fileId: d.fileId, file: d.file, uploadedAt: d.createdAt.toISOString(), employee: { id: d.employee.id, code: d.employee.code, name: fullName(d.employee) }, verifiedBy: d.verifiedBy?.email ?? null, verifiedAt: d.verifiedAt?.toISOString() ?? null, reviewNote: d.reviewNote }));
  },

  async reviewDocument(auth: AuthContext, employeeId: string, documentId: string, decision: 'verify' | 'reject', note: string | undefined, request: Request) {
    await assertEmployeeInScope(auth, employeeId);
    const d = await db.employeeDocument.findFirst({ where: { id: documentId, employeeId } });
    if (!d) throw notFound('Document');
    if (d.status !== 'PENDING') throw conflict('This document has already been reviewed.');
    if (employeeId === auth.employee?.id) throw forbidden('You can’t verify your own documents.');
    if (decision === 'reject' && !note?.trim()) throw unprocessable('Say why the document is rejected.');
    await db.employeeDocument.update({ where: { id: documentId }, data: { status: decision === 'verify' ? 'VERIFIED' : 'REJECTED', verifiedById: auth.userId, verifiedAt: new Date(), reviewNote: note?.trim() || null } });
    await notificationService.toEmployee(employeeId, { kind: 'document.reviewed', title: `“${d.title}” was ${decision === 'verify' ? 'verified' : 'rejected'}`, body: note ?? '', link: '/profile' });
    await audit({ auth, request, action: decision === 'verify' ? 'DOCUMENT_VERIFIED' : 'DOCUMENT_REJECTED', entity: 'employee_document', entityId: documentId });
  },

  /** HR uploads a document on an employee's behalf (e.g. contract, Form 16). Starts verified, since HR issued it. */
  async uploadForEmployee(auth: AuthContext, employeeId: string, file: File, title: string, category: string, request: Request) {
    await assertEmployeeInScope(auth, employeeId);
    if (!(DOC_CATEGORIES as readonly string[]).includes(category)) throw unprocessable(`category must be one of: ${DOC_CATEGORIES.join(', ')}.`);
    const saved = await fileService.save(file, auth.userId, 'employee-document');
    const doc = await db.employeeDocument.create({ data: { employeeId, fileId: saved.id, category: category as (typeof DOC_CATEGORIES)[number], title: title.trim() || saved.originalName, status: 'VERIFIED', verifiedById: auth.userId, verifiedAt: new Date() } });
    await notificationService.toEmployee(employeeId, { kind: 'document.issued', title: `HR added “${doc.title}” to your documents`, link: category === 'TAX' ? '/pay' : '/profile' });
    await audit({ auth, request, action: 'UPLOADED', entity: 'employee_document', entityId: doc.id, detail: { employeeId, category } });
    return { id: doc.id, fileId: saved.id };
  },
};
