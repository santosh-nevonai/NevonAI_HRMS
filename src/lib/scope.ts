import { me } from '@/constants/hrms-data';
import type { Employee } from '@/types/hrms';
import type { Scope } from '@/types/rbac';

/** Filters employees to the role's data scope, relative to the signed-in employee. */
export function inScope(list: Employee[], scope: Scope) {
  if (scope === 'Organization') return list;
  if (scope === 'Department') return list.filter(emp => emp.dept === me.dept);
  if (scope === 'Team') return list.filter(emp => emp.managerId === me.id || emp.id === me.id);
  return list.filter(emp => emp.id === me.id);
}
