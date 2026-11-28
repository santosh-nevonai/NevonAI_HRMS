import 'server-only';
import { db } from '../db/client';
import { notFound } from '../http';
import { userRepository } from '../repositories/user.repository';

export type NotificationInput = { kind: string; title: string; body?: string; link?: string };

/** In-app notifications. Email/SMS delivery is added in Phase 4. */
export const notificationService = {
  async toUsers(userIds: string[], input: NotificationInput) {
    const unique = [...new Set(userIds)];
    if (!unique.length) return;
    await db.notification.createMany({ data: unique.map(userId => ({ userId, kind: input.kind, title: input.title, body: input.body ?? '', link: input.link ?? null })) });
  },
  async toEmployee(employeeId: string | null, input: NotificationInput) {
    if (!employeeId) return;
    const userId = await userRepository.idForEmployee(employeeId);
    if (userId) await notificationService.toUsers([userId], input);
  },
  async toRole(roleKey: string, input: NotificationInput) {
    await notificationService.toUsers(await userRepository.idsWithRole(roleKey), input);
  },
  async list(userId: string, { unreadOnly = false, take = 50 } = {}) {
    const where = { userId, ...(unreadOnly ? { readAt: null } : {}) };
    const [items, unread] = await Promise.all([
      db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take }),
      db.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { data: items, unread };
  },
  async markRead(userId: string, id: string) {
    const result = await db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (!result.count && !(await db.notification.findFirst({ where: { id, userId }, select: { id: true } }))) throw notFound('Notification');
  },
  markAllRead: (userId: string) => db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } }),
};
