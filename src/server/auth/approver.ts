import 'server-only';
import { OVERRIDE_ROLES, requireAuth } from '@/server/auth/guard';
import { can } from '@/server/auth/permissions';
import { forbidden } from '@/server/http';

/** Approvers: anyone who can approve time requests or payroll items, plus override roles. The engine then checks the specific step. */
export async function requireApprover() {
  const auth = await requireAuth();
  if (!can(auth, 'time', 'approve') && !can(auth, 'payroll', 'approve') && !OVERRIDE_ROLES.has(auth.role.key)) throw forbidden();
  return auth;
}
