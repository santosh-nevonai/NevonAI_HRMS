import 'server-only';
import { db } from '../db/client';

export const userRepository = {
  findByEmail: (email: string) => db.user.findUnique({ where: { email: email.toLowerCase() }, include: { role: true, employee: { select: { firstName: true, lastName: true } } } }),
  findById: (id: string) => db.user.findUnique({ where: { id }, include: { role: true } }),
  recordFailedLogin: (id: string, failedLogins: number, lockedUntil: Date | null) => db.user.update({ where: { id }, data: { failedLogins, lockedUntil } }),
  recordLogin: (id: string) => db.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } }),
  /** User ids of everyone holding a role (for role-based approval steps and notifications). */
  idsWithRole: async (roleKey: string) => (await db.user.findMany({ where: { status: 'ACTIVE', role: { key: roleKey } }, select: { id: true } })).map(u => u.id),
  /** The user account linked to an employee, if any. */
  idForEmployee: async (employeeId: string) => (await db.user.findUnique({ where: { employeeId }, select: { id: true } }))?.id ?? null,
};
