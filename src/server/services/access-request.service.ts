import 'server-only';
import type { AuthContext } from '../auth/permissions';
import { rateLimit } from '../auth/rate-limit';
import { db } from '../db/client';
import { isProduction } from '../env';
import { clientIp, conflict, notFound, unprocessable } from '../http';
import { audit } from './audit.service';
import { deliverLink, INVITE_TTL_MS, issuePasswordToken } from './auth.service';
import { notificationService } from './notification.service';

/** Only company addresses can request access. */
export const ALLOWED_EMAIL_DOMAIN = 'nevonai.com';

export const accessRequestService = {
  /** Public: the /register page. Duplicate pending requests are absorbed silently. */
  async submit(input: { fullName: string; email: string; employeeCode?: string; department?: string }, request: Request) {
    rateLimit(`access:ip:${clientIp(request)}`, 5, 60 * 60_000);
    const email = input.email.trim().toLowerCase();
    if (!email.endsWith('@' + ALLOWED_EMAIL_DOMAIN)) throw unprocessable('Use your NevonAI work email address.');
    const existingUser = await db.user.findUnique({ where: { email }, select: { id: true } });
    const pending = await db.accessRequest.findFirst({ where: { email, status: 'PENDING' }, select: { id: true } });
    // Same response either way, so the form can't be used to find out who already has an account.
    if (existingUser || pending) return;
    const created = await db.accessRequest.create({ data: { fullName: input.fullName.trim(), email, employeeCode: input.employeeCode?.trim().toUpperCase() || null, department: input.department || null } });
    await notificationService.toRole('HR_ADMIN', { kind: 'access.requested', title: `Access requested by ${created.fullName}`, link: '/settings' });
    await audit({ request, action: 'ACCESS_REQUESTED', entity: 'access_request', entityId: created.id, detail: { email } });
  },

  list: (status?: 'PENDING' | 'APPROVED' | 'REJECTED') =>
    db.accessRequest.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 200 }),

  /** Approving creates the user (no password yet) and issues a 72-hour set-password link. */
  async review(id: string, auth: AuthContext, input: { decision: 'approve' | 'reject'; roleKey?: string; employeeCode?: string; note?: string }, request: Request) {
    const item = await db.accessRequest.findUnique({ where: { id } });
    if (!item) throw notFound('Access request');
    if (item.status !== 'PENDING') throw conflict('This request has already been reviewed.');

    if (input.decision === 'reject') {
      await db.accessRequest.update({ where: { id }, data: { status: 'REJECTED', reviewedById: auth.userId, reviewedAt: new Date(), reviewNote: input.note ?? null } });
      await audit({ auth, request, action: 'ACCESS_REJECTED', entity: 'access_request', entityId: id });
      return { status: 'REJECTED' as const };
    }

    const role = await db.role.findUnique({ where: { key: input.roleKey ?? 'EMPLOYEE' } });
    if (!role) throw unprocessable('Unknown role.');
    if (role.key === 'SUPER_ADMIN' && auth.role.key !== 'SUPER_ADMIN') throw unprocessable('Only a Super Admin can grant Super Admin.');
    const code = (input.employeeCode ?? item.employeeCode ?? '').toUpperCase();
    const employee = code
      ? await db.employee.findUnique({ where: { code }, select: { id: true, user: { select: { id: true } } } })
      : await db.employee.findUnique({ where: { workEmail: item.email }, select: { id: true, user: { select: { id: true } } } });
    if (code && !employee) throw unprocessable(`No employee with ID ${code}.`);
    if (employee?.user) throw conflict('That employee already has an account.');

    const user = await db.$transaction(async tx => {
      const created = await tx.user.create({ data: { email: item.email, roleId: role.id, employeeId: employee?.id ?? null } });
      await tx.accessRequest.update({ where: { id }, data: { status: 'APPROVED', reviewedById: auth.userId, reviewedAt: new Date(), reviewNote: input.note ?? null } });
      return created;
    });
    const token = await issuePasswordToken(user.id, INVITE_TTL_MS);
    const link = `/reset-password?token=${token}&invite=1`;
    deliverLink(item.email, 'Account invite', link);
    await audit({ auth, request, action: 'ACCESS_APPROVED', entity: 'access_request', entityId: id, detail: { userId: user.id, role: role.name } });
    // Returned only outside production so the flow can be tested before email delivery exists.
    return { status: 'APPROVED' as const, userId: user.id, ...(isProduction() ? {} : { devInviteLink: link }) };
  },
};
