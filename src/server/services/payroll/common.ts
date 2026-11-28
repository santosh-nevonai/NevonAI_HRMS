import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import type { StatutoryRules, StructureComponent } from '../../payroll/rules';
import { DEFAULT_RULES, statutoryRulesSchema, structureComponentsSchema } from '../../payroll/rules';

export const num = (v: { toString(): string } | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v.toString()));

export function periodBounds(period: string) {
  const [y, m] = period.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  return { first, last, firstIso: first.toISOString().slice(0, 10), lastIso: last.toISOString().slice(0, 10), days: last.getUTCDate() };
}

/** The rules in force for a period: the latest saved version effective on or before its last day, else the placeholders. */
export async function rulesFor(period: string): Promise<{ id: string | null; rules: StatutoryRules; effectiveFrom: string | null }> {
  const row = await db.statutoryConfig.findFirst({ where: { effectiveFrom: { lte: periodBounds(period).last } }, orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }] });
  if (!row) return { id: null, rules: DEFAULT_RULES, effectiveFrom: null };
  const parsed = statutoryRulesSchema.safeParse(row.rules);
  return { id: row.id, rules: parsed.success ? parsed.data : DEFAULT_RULES, effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10) };
}

export function parseComponents(value: unknown): StructureComponent[] {
  const parsed = structureComponentsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export type Compensation = { annualCtc: number; effectiveFrom: string; structure: { id: string; name: string; components: StructureComponent[] } };

/** Each employee's compensation in force on `date` (latest effectiveFrom ≤ date). */
export async function compensationOn(employeeIds: string[], date: Date) {
  const rows = await db.employeeCompensation.findMany({
    where: { employeeId: { in: employeeIds }, effectiveFrom: { lte: date } },
    orderBy: [{ employeeId: 'asc' }, { effectiveFrom: 'desc' }],
    include: { structure: { select: { id: true, name: true, components: true } } },
  });
  const map = new Map<string, Compensation>();
  for (const r of rows) {
    if (map.has(r.employeeId)) continue;
    map.set(r.employeeId, { annualCtc: num(r.annualCtc), effectiveFrom: r.effectiveFrom.toISOString().slice(0, 10), structure: { id: r.structure.id, name: r.structure.name, components: parseComponents(r.structure.components) } });
  }
  return map;
}

/** Amounts are shown only to roles with salary field access. */
export const seesPay = (auth: AuthContext) => auth.fields.salary;
export const amount = (auth: AuthContext, n: number) => (seesPay(auth) ? n : null);

export type HistoryEntry = { step: string; at: string; by: string; userId: string };
export const historyEntry = (auth: AuthContext, step: string): HistoryEntry => ({ step, at: new Date().toISOString(), by: auth.name, userId: auth.userId });

/** "2026-11" + 2 → "2027-01". */
export function addMonths(period: string, n: number) {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
