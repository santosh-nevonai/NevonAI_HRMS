/* Pure approval-routing logic (no I/O), unit-tested in tests/unit/approval-chain.test.ts. */

/** One level of a workflow, stored as JSON on ApprovalWorkflow.levels. */
export type LevelSpec =
  | { type: 'reporting_manager'; label?: string; when?: Condition }
  | { type: 'department_head'; label?: string; when?: Condition }
  | { type: 'role'; roleKey: string; label?: string; when?: Condition };

/** Optional rule for including a level, e.g. department head only for leave longer than 3 days. */
export type Condition = { minDays?: number; minAmount?: number };
export type RequestContext = { days?: number; amount?: number };
export type Requester = { id: string; managerId: string | null; departmentHeadId: string | null };
export type PlannedStep = { label: string; approverEmployeeId: string | null; approverRoleKey: string | null };

const DEFAULT_LABELS = { reporting_manager: 'Reporting manager', department_head: 'Department head', role: 'Approver' } as const;
/** Used when no level resolves to anyone (e.g. the CEO's own leave), so a request is never stuck. */
export const FALLBACK_ROLE = 'HR_ADMIN';

function applies(when: Condition | undefined, context: RequestContext) {
  if (!when) return true;
  if (when.minDays !== undefined && (context.days ?? 0) < when.minDays) return false;
  if (when.minAmount !== undefined && (context.amount ?? 0) < when.minAmount) return false;
  return true;
}

/**
 * Turns a workflow's levels into concrete steps for one requester, following the employee tree:
 * skips levels whose condition fails, levels with nobody to route to, the requester approving
 * their own request, and the same person approving twice in a row.
 */
export function buildChain(levels: LevelSpec[], requester: Requester, context: RequestContext = {}): PlannedStep[] {
  const steps: PlannedStep[] = [];
  for (const level of levels) {
    if (!applies(level.when, context)) continue;
    const label = level.label ?? DEFAULT_LABELS[level.type];
    if (level.type === 'role') {
      steps.push({ label, approverEmployeeId: null, approverRoleKey: level.roleKey });
      continue;
    }
    const approver = level.type === 'reporting_manager' ? requester.managerId : requester.departmentHeadId;
    if (!approver || approver === requester.id) continue;
    if (steps.some(s => s.approverEmployeeId === approver)) continue;
    steps.push({ label, approverEmployeeId: approver, approverRoleKey: null });
  }
  return steps.length ? steps : [{ label: 'HR', approverEmployeeId: null, approverRoleKey: FALLBACK_ROLE }];
}

/** Parses and validates stored JSON levels (bad config fails loudly rather than mis-routing). */
export function parseLevels(value: unknown): LevelSpec[] {
  if (!Array.isArray(value) || !value.length) throw new Error('Workflow levels must be a non-empty array');
  return value.map((raw, i) => {
    const level = raw as Partial<LevelSpec> & { roleKey?: string };
    if (level.type === 'role' && typeof level.roleKey !== 'string') throw new Error(`Level ${i + 1}: role levels need a roleKey`);
    if (level.type !== 'role' && level.type !== 'reporting_manager' && level.type !== 'department_head') throw new Error(`Level ${i + 1}: unknown type`);
    return level as LevelSpec;
  });
}
