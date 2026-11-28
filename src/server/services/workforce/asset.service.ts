import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { scopeOf } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { conflict, notFound, unprocessable } from '../../http';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { notificationService } from '../notification.service';
import { assertEmployeeInScope, fullName, workforceScope } from './common';

export type AssetStatus = 'IN_STOCK' | 'ALLOCATED' | 'RETURN_DUE' | 'RETIRED';
const include = { assignments: { where: { returnedOn: null }, include: { employee: { select: { id: true, code: true, firstName: true, lastName: true, status: true } } } } } as const;
type Row = Prisma.AssetGetPayload<{ include: typeof include }>;

function present(a: Row) {
  const current = a.assignments[0];
  return {
    id: a.id, tag: a.tag, type: a.type, model: a.model, serialNo: a.serialNo, status: a.status, condition: a.condition, notes: a.notes,
    holder: current ? { id: current.employee.id, code: current.employee.code, name: fullName(current.employee), status: current.employee.status, since: isoDay(current.assignedOn) } : null,
  };
}

export const assetService = {
  /** Assets held by people in scope; unassigned stock is visible to organization-wide roles only. */
  async list(auth: AuthContext, q: { type?: string; status?: AssetStatus; search?: string }) {
    const holders = await workforceScope(auth);
    const scopeFilter: Prisma.AssetWhereInput = scopeOf(auth, 'employees') === 'Organization' ? {} : { assignments: { some: { returnedOn: null, employee: holders } } };
    const rows = await db.asset.findMany({
      where: { AND: [scopeFilter, q.type ? { type: q.type } : {}, q.status ? { status: q.status } : {}, q.search ? { OR: [{ tag: { contains: q.search, mode: 'insensitive' } }, { model: { contains: q.search, mode: 'insensitive' } }] } : {}] },
      orderBy: { tag: 'asc' }, include,
    });
    const data = rows.map(present);
    const count = (s: AssetStatus) => data.filter(a => a.status === s).length;
    return { data, totals: { total: data.length, allocated: count('ALLOCATED'), inStock: count('IN_STOCK'), returnDue: count('RETURN_DUE'), retired: count('RETIRED') }, types: [...new Set(data.map(a => a.type))].sort() };
  },

  async history(auth: AuthContext, id: string) {
    const rows = await db.assetAssignment.findMany({ where: { assetId: id }, orderBy: { assignedOn: 'desc' }, include: { employee: { select: { code: true, firstName: true, lastName: true } } } });
    return rows.map(r => ({ employee: { code: r.employee.code, name: fullName(r.employee) }, assignedOn: isoDay(r.assignedOn), returnedOn: r.returnedOn ? isoDay(r.returnedOn) : null, conditionOnReturn: r.conditionOnReturn }));
  },

  async save(auth: AuthContext, id: string | null, input: { tag?: string; type: string; model: string; serialNo?: string | null; condition?: string; notes?: string; retired?: boolean }, request: Request) {
    if (!id && (!input.tag || await db.asset.findUnique({ where: { tag: input.tag } }))) throw conflict('That asset tag is missing or already used.');
    const existing = id ? await db.asset.findUnique({ where: { id }, include }) : null;
    if (id && !existing) throw notFound('Asset');
    if (input.retired && existing?.assignments.length) throw conflict('Recover the asset before retiring it.');
    const data = { type: input.type.trim(), model: input.model.trim(), serialNo: input.serialNo ?? null, condition: input.condition ?? 'Good', notes: input.notes ?? '', ...(input.retired !== undefined ? { status: input.retired ? 'RETIRED' as const : existing?.status === 'RETIRED' ? 'IN_STOCK' as const : existing?.status } : {}) };
    const saved = id ? await db.asset.update({ where: { id }, data, include }) : await db.asset.create({ data: { ...data, tag: input.tag!.trim().toUpperCase() }, include });
    await audit({ auth, request, action: id ? 'UPDATED' : 'CREATED', entity: 'asset', entityId: saved.tag, detail: { type: saved.type, status: saved.status } });
    return present(saved);
  },

  async assign(auth: AuthContext, id: string, employeeId: string, assignedOn: string | undefined, request: Request) {
    await assertEmployeeInScope(auth, employeeId);
    const asset = await db.asset.findUnique({ where: { id }, include });
    if (!asset) throw notFound('Asset');
    if (asset.status !== 'IN_STOCK') throw conflict(`${asset.tag} isn’t in stock (${asset.status.toLowerCase().replace('_', ' ')}).`);
    const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { status: true, firstName: true, lastName: true } });
    if (emp.status === 'EXITED') throw unprocessable('Can’t allocate assets to someone who has left.');
    await db.$transaction([
      db.assetAssignment.create({ data: { assetId: id, employeeId, assignedOn: dateOnly(assignedOn ?? istDate()), assignedById: auth.userId } }),
      db.asset.update({ where: { id }, data: { status: emp.status === 'NOTICE_PERIOD' ? 'RETURN_DUE' : 'ALLOCATED' } }),
    ]);
    await notificationService.toEmployee(employeeId, { kind: 'asset.assigned', title: `${asset.type} ${asset.tag} (${asset.model}) has been issued to you` });
    await audit({ auth, request, action: 'ASSIGNED', entity: 'asset', entityId: asset.tag, detail: { employeeId } });
    return present(await db.asset.findUniqueOrThrow({ where: { id }, include }));
  },

  async recover(auth: AuthContext, id: string, input: { condition: string; returnedOn?: string }, request: Request) {
    const asset = await db.asset.findUnique({ where: { id }, include });
    if (!asset) throw notFound('Asset');
    const current = asset.assignments[0];
    if (!current) throw conflict(`${asset.tag} isn’t allocated to anyone.`);
    await assertEmployeeInScope(auth, current.employeeId);
    await db.$transaction([
      db.assetAssignment.update({ where: { id: current.id }, data: { returnedOn: dateOnly(input.returnedOn ?? istDate()), conditionOnReturn: input.condition } }),
      db.asset.update({ where: { id }, data: { status: 'IN_STOCK', condition: input.condition } }),
    ]);
    await audit({ auth, request, action: 'RECOVERED', entity: 'asset', entityId: asset.tag, detail: { from: current.employee.code, condition: input.condition } });
    return present(await db.asset.findUniqueOrThrow({ where: { id }, include }));
  },
};
