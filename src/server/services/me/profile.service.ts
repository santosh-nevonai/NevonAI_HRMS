import 'server-only';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { unprocessable } from '../../http';
import { isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { fileService } from '../file.service';
import { notificationService } from '../notification.service';
import type { MeContext } from './common';
import { num } from './common';

/** Fields an employee may ask to change. Everything else is maintained by HR in Workforce. */
export const EDITABLE_FIELDS = ['phone', 'location', 'bankAccount', 'bankIfsc', 'pan', 'uan'] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];
export const UPLOAD_CATEGORIES = ['ID_PROOF', 'ADDRESS_PROOF', 'CERTIFICATE', 'CONTRACT', 'OTHER'] as const;

export const profileService = {
  /** Own record, unmasked. */
  async get(me: MeContext) {
    const e = await db.employee.findUniqueOrThrow({
      where: { id: me.employee.id },
      include: {
        department: { select: { name: true, parent: { select: { name: true } } } },
        designation: { select: { title: true, grade: true } },
        manager: { select: { code: true, firstName: true, lastName: true } },
      },
    });
    const pending = await db.profileChangeRequest.findMany({ where: { employeeId: e.id, status: 'PENDING' }, select: { id: true, changes: true, createdAt: true } });
    return {
      id: e.id, code: e.code, firstName: e.firstName, lastName: e.lastName, workEmail: e.workEmail, phone: e.phone, location: e.location,
      department: e.department.parent ? `${e.department.parent.name} · ${e.department.name}` : e.department.name,
      designation: e.designation.title, grade: e.designation.grade, status: e.status,
      dateOfJoining: isoDay(e.dateOfJoining), dateOfBirth: e.dateOfBirth ? isoDay(e.dateOfBirth) : null, showBirthday: e.showBirthday,
      manager: e.manager ? { code: e.manager.code, name: `${e.manager.firstName} ${e.manager.lastName}` } : null,
      annualCtc: num(e.annualCtc), bankAccount: e.bankAccount, bankIfsc: e.bankIfsc, pan: e.pan, uan: e.uan, esiNumber: e.esiNumber,
      pendingChanges: pending.map(p => ({ id: p.id, changes: p.changes, submittedAt: p.createdAt.toISOString() })),
    };
  },

  async requestChange(me: MeContext, input: { changes: Partial<Record<EditableField, string>>; reason: string }, request: Request) {
    const current = await db.employee.findUniqueOrThrow({ where: { id: me.employee.id }, select: { phone: true, location: true, bankAccount: true, bankIfsc: true, pan: true, uan: true } });
    const changes: Record<string, { from: string | null; to: string }> = {};
    for (const field of EDITABLE_FIELDS) {
      const to = input.changes[field]?.trim();
      if (to !== undefined && to !== '' && to !== (current[field] ?? '')) changes[field] = { from: current[field] ?? null, to };
    }
    if (!Object.keys(changes).length) throw unprocessable('Change at least one field.');
    const created = await db.profileChangeRequest.create({ data: { employeeId: me.employee.id, changes: changes as Prisma.InputJsonValue, reason: input.reason.trim() } });
    await notificationService.toRole('HR_EXECUTIVE', { kind: 'profile.change', title: `${me.name} asked to update ${Object.keys(changes).join(', ')}`, link: '/employees' });
    // Store which fields changed, not the new bank/PAN values, in the audit log.
    await audit({ auth: me, request, action: 'CHANGE_REQUESTED', entity: 'employee', entityId: me.employee.code, detail: { fields: Object.keys(changes), requestId: created.id } });
    return { id: created.id, status: created.status, fields: Object.keys(changes) };
  },

  async documents(me: MeContext) {
    const rows = await db.employeeDocument.findMany({ where: { employeeId: me.employee.id, category: { not: 'TAX' } }, orderBy: { createdAt: 'desc' }, include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true } } } });
    return rows.map(d => ({ id: d.id, title: d.title, category: d.category, status: d.status, fileId: d.fileId, file: d.file, uploadedAt: d.createdAt.toISOString() }));
  },

  async uploadDocument(me: MeContext, file: File, title: string, category: (typeof UPLOAD_CATEGORIES)[number], request: Request) {
    const saved = await fileService.save(file, me.userId, 'employee-document');
    const doc = await db.employeeDocument.create({ data: { employeeId: me.employee.id, fileId: saved.id, category, title: title.trim() || saved.originalName } });
    await notificationService.toRole('HR_EXECUTIVE', { kind: 'document.uploaded', title: `${me.name} uploaded “${doc.title}” for verification`, link: '/employees' });
    await audit({ auth: me, request, action: 'UPLOADED', entity: 'employee_document', entityId: doc.id, detail: { category, fileId: saved.id } });
    return { id: doc.id, title: doc.title, category: doc.category, status: doc.status, fileId: saved.id };
  },
};
