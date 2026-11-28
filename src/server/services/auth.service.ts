import 'server-only';
import type { AuthContext } from '../auth/permissions';
import { hashPassword, passwordProblems, verifyPassword } from '../auth/password';
import { rateLimit } from '../auth/rate-limit';
import { createSession, destroySession } from '../auth/session';
import { hashToken, newToken } from '../auth/tokens';
import { db } from '../db/client';
import { isProduction } from '../env';
import { clientIp, HttpError, unauthorized, unprocessable } from '../http';
import { userRepository } from '../repositories/user.repository';
import { audit } from './audit.service';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_MS = 60 * 60_000;
export const INVITE_TTL_MS = 72 * 60 * 60_000;
const GENERIC_LOGIN_ERROR = 'Incorrect email or password.';
// Verified when the email is unknown so response time doesn't reveal which accounts exist.
let dummyHash: Promise<string> | null = null;

/** Creates a single-use password link token for a user (password reset or first-time invite). */
export async function issuePasswordToken(userId: string, ttlMs: number) {
  const token = newToken();
  await db.passwordReset.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

/** Until email delivery exists (Phase 4), links are written to the server log in development only. */
export function deliverLink(email: string, purpose: string, path: string) {
  if (!isProduction()) console.info(`[auth] ${purpose} link for ${email}: ${path}`);
}

export const authService = {
  async login(emailInput: string, password: string, request: Request) {
    const email = emailInput.trim().toLowerCase();
    rateLimit(`login:ip:${clientIp(request)}`, 20, 15 * 60_000);
    rateLimit(`login:email:${email}`, 10, 15 * 60_000);
    const user = await userRepository.findByEmail(email);
    if (!user) {
      dummyHash ??= hashPassword('timing-equaliser-not-a-real-password');
      await verifyPassword(await dummyHash, password);
      await audit({ request, action: 'LOGIN_FAILED', entity: 'session', detail: { email, reason: 'unknown email' } });
      throw unauthorized(GENERIC_LOGIN_ERROR);
    }
    const actor = { userId: user.id, name: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email, role: user.role.name };
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}.`);
    }
    if (user.status !== 'ACTIVE' || !(await verifyPassword(user.passwordHash, password))) {
      const failed = user.failedLogins + 1;
      const lockedUntil = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;
      await userRepository.recordFailedLogin(user.id, lockedUntil ? 0 : failed, lockedUntil);
      await audit({ request, actor, action: lockedUntil ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED', entity: 'user', entityId: user.id });
      throw unauthorized(GENERIC_LOGIN_ERROR);
    }
    await userRepository.recordLogin(user.id);
    await createSession(user.id, request);
    await audit({ request, actor, action: 'LOGIN', entity: 'session', entityId: user.id });
  },

  async logout(request: Request) {
    const userId = await destroySession();
    if (!userId) return;
    const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, role: { select: { name: true } }, employee: { select: { firstName: true, lastName: true } } } });
    const name = user?.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user?.email ?? null;
    await audit({ request, actor: { userId, name, role: user?.role.name ?? null }, action: 'LOGOUT', entity: 'session', entityId: userId });
  },

  /** Always succeeds from the caller's point of view, so it can't be used to discover accounts. */
  async forgotPassword(emailInput: string, request: Request) {
    const email = emailInput.trim().toLowerCase();
    rateLimit(`forgot:ip:${clientIp(request)}`, 10, 60 * 60_000);
    rateLimit(`forgot:email:${email}`, 3, 60 * 60_000);
    const user = await userRepository.findByEmail(email);
    if (!user || user.status !== 'ACTIVE') return;
    const token = await issuePasswordToken(user.id, RESET_TTL_MS);
    deliverLink(email, 'Password reset', `/reset-password?token=${token}`);
    await audit({ request, actor: { userId: user.id, name: null, role: user.role.name }, action: 'PASSWORD_RESET_REQUESTED', entity: 'user', entityId: user.id });
  },

  async resetPassword(token: string, newPassword: string, request: Request) {
    rateLimit(`reset:ip:${clientIp(request)}`, 20, 60 * 60_000);
    const problems = passwordProblems(newPassword);
    if (problems.length) throw unprocessable(`Your new password needs ${problems.join(' and ')}.`);
    const reset = await db.passwordReset.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) throw unprocessable('This link is invalid or has expired. Request a new one.');
    const passwordHash = await hashPassword(newPassword);
    await db.$transaction([
      db.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
      db.passwordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: new Date() } }),
      db.user.update({ where: { id: reset.userId }, data: { passwordHash, passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } }),
      db.session.deleteMany({ where: { userId: reset.userId } }),
    ]);
    await audit({ request, actor: { userId: reset.userId, name: null, role: null }, action: 'PASSWORD_RESET', entity: 'user', entityId: reset.userId });
  },

  async changePassword(auth: AuthContext, currentPassword: string, newPassword: string, request: Request) {
    rateLimit(`change:user:${auth.userId}`, 10, 15 * 60_000);
    const user = await db.user.findUniqueOrThrow({ where: { id: auth.userId } });
    if (!(await verifyPassword(user.passwordHash, currentPassword))) throw unprocessable('Your current password is incorrect.');
    const problems = passwordProblems(newPassword);
    if (problems.length) throw unprocessable(`Your new password needs ${problems.join(' and ')}.`);
    if (await verifyPassword(user.passwordHash, newPassword)) throw unprocessable('Choose a password you haven’t just used.');
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date() } }),
      // Sign out everywhere else; keep this session.
      db.session.deleteMany({ where: { userId: user.id, id: { not: auth.sessionId } } }),
    ]);
    await audit({ auth, request, action: 'PASSWORD_CHANGED', entity: 'user', entityId: user.id });
  },
};
