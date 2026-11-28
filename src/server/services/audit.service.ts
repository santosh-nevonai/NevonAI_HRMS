import 'server-only';
import type { AuthContext } from '../auth/permissions';
import { db } from '../db/client';
import type { Prisma } from '../db/generated/client';
import { clientIp } from '../http';

type Actor = { userId: string | null; name: string | null; role: string | null };

export type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  detail?: Prisma.InputJsonValue;
  /** The signed-in user; omit for public or system actions and pass `actor` instead. */
  auth?: AuthContext | null;
  actor?: Actor;
  request?: Request;
};

/** Appends an entry to the audit log. Never throws into the caller's flow. */
export async function audit({ action, entity, entityId, detail, auth, actor, request }: AuditInput) {
  const who: Actor = auth ? { userId: auth.userId, name: auth.name, role: auth.role.name } : actor ?? { userId: null, name: 'System', role: null };
  try {
    await db.auditLog.create({
      data: { action, entity, entityId: entityId ?? null, detail, actorUserId: who.userId, actorName: who.name, actorRole: who.role, ip: request ? clientIp(request) : null },
    });
  } catch (error) {
    console.error('[audit] failed to write entry', { action, entity, entityId }, error);
  }
}
