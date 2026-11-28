import 'server-only';
import type { Action, ModuleKey } from '../../types/rbac';
import { forbidden, unauthorized } from '../http';
import { can } from './permissions';
import type { AuthContext } from './permissions';
import { getAuth } from './session';

/** The signed-in user, or a 401. */
export async function requireAuth(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) throw unauthorized();
  return auth;
}

/** The signed-in user if their role allows `action` on `module`, otherwise 401/403. */
export async function requirePermission(module: ModuleKey, action: Action): Promise<AuthContext> {
  const auth = await requireAuth();
  if (!can(auth, module, action)) throw forbidden();
  return auth;
}

/** Roles allowed to override an approval chain (act on any pending step). */
export const OVERRIDE_ROLES = new Set(['SUPER_ADMIN', 'HR_ADMIN']);
