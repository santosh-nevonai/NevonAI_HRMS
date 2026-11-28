import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, SESSION_IDLE_HOURS, SESSION_MAX_DAYS } from '../../constants/auth';
import type { Action, ModuleKey, Scope, SensitiveField } from '../../types/rbac';
import { db } from '../db/client';
import { isProduction } from '../env';
import { clientIp } from '../http';
import type { AuthContext, Grants } from './permissions';
import { hashToken, newToken } from './tokens';

const IDLE_MS = SESSION_IDLE_HOURS * 3_600_000;
const MAX_MS = SESSION_MAX_DAYS * 86_400_000;
const TOUCH_AFTER_MS = 5 * 60_000; // refresh lastSeen/expiry at most every 5 minutes

async function setCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: isProduction(), sameSite: 'lax', path: '/', expires });
}

export async function clearSessionCookie() {
  (await cookies()).set(SESSION_COOKIE, '', { httpOnly: true, secure: isProduction(), sameSite: 'lax', path: '/', maxAge: 0 });
}

/** Starts a session for a user and sets the HttpOnly cookie. */
export async function createSession(userId: string, request: Request) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + IDLE_MS);
  const session = await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, ip: clientIp(request), userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null },
  });
  await setCookie(token, expiresAt);
  return session;
}

const userInclude = {
  role: { include: { permissions: true, fieldAccess: true } },
  employee: { select: { id: true, code: true, firstName: true, lastName: true, departmentId: true, managerId: true } },
} as const;

/** Resolves the current request's session into an AuthContext, or null when signed out or expired. */
export async function getAuth(): Promise<AuthContext | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { include: userInclude } } });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || now - session.createdAt.getTime() > MAX_MS || session.user.status !== 'ACTIVE') {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (now - session.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
    const expiresAt = new Date(Math.min(now + IDLE_MS, session.createdAt.getTime() + MAX_MS));
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now), expiresAt } });
    // Cookies can only be written from route handlers / server actions; ignore elsewhere.
    await setCookie(token, expiresAt).catch(() => undefined);
  }
  const { user } = session;
  const permissions: Grants = {};
  for (const p of user.role.permissions) permissions[p.module as ModuleKey] = { actions: p.actions as Action[], scope: p.scope as Scope };
  const fields = { salary: false, bank: false, statutory: false } as Record<SensitiveField, boolean>;
  for (const f of user.role.fieldAccess) fields[f.field as SensitiveField] = f.visible;
  const name = user.employee ? `${user.employee.firstName} ${user.employee.lastName}`.trim() : user.email;
  return {
    sessionId: session.id, userId: user.id, email: user.email, name,
    role: { key: user.role.key, name: user.role.name },
    employee: user.employee ? { id: user.employee.id, code: user.employee.code, departmentId: user.employee.departmentId, managerId: user.employee.managerId } : null,
    permissions, fields,
  };
}

/** Ends the current session (if any) and clears the cookie. Returns the user id that was signed in. */
export async function destroySession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  let userId: string | null = null;
  if (token) {
    const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, select: { id: true, userId: true } });
    if (session) { userId = session.userId; await db.session.delete({ where: { id: session.id } }); }
  }
  await clearSessionCookie();
  return userId;
}
