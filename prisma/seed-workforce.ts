/* Seed data for Workforce: checklist templates, onboarding/exit checklists, assets, probation and exit dates. Idempotent. */
import { assets as sampleAssets, lifecycle as sampleLifecycle } from '../src/constants/hrms-data';
import type { Prisma, PrismaClient } from '../src/server/db/generated/client';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const addMonths = (date: Date, months: number) => { const x = new Date(date); x.setUTCMonth(x.getUTCMonth() + months); return x; };

const TEMPLATES = [
  { kind: 'ONBOARDING' as const, name: 'Standard onboarding', tasks: [
    { label: 'Offer accepted & documents collected', owner: 'Talent acquisition' }, { label: 'Background verification', owner: 'HR' },
    { label: 'Laptop & ID card issued', owner: 'IT' }, { label: 'Payroll & bank setup', owner: 'Payroll' }, { label: 'Buddy assigned & day-one plan', owner: 'Manager' },
    { label: 'Policies acknowledged', owner: 'HR' },
  ] },
  { kind: 'OFFBOARDING' as const, name: 'Standard offboarding', tasks: [
    { label: 'Resignation accepted', owner: 'Manager' }, { label: 'Knowledge transfer plan', owner: 'Manager' }, { label: 'Asset return (laptop, ID card)', owner: 'IT' },
    { label: 'Access revoked on last day', owner: 'IT' }, { label: 'Exit interview', owner: 'HR' }, { label: 'Full & final settlement', owner: 'Payroll' },
  ] },
];

export async function seedWorkforce(db: PrismaClient, ids: Map<string, string>) {
  const templateIds = new Map<string, string>();
  for (const t of TEMPLATES) {
    const row = await db.lifecycleTemplate.upsert({ where: { kind_name: { kind: t.kind, name: t.name } }, create: { kind: t.kind, name: t.name, tasks: t.tasks as unknown as Prisma.InputJsonValue }, update: {} });
    templateIds.set(t.kind, row.id);
  }

  // Probation end = joining + 6 months; Farah is serving notice.
  for (const [code, id] of ids) {
    const e = await db.employee.findUniqueOrThrow({ where: { id }, select: { dateOfJoining: true, probationEndsOn: true } });
    if (!e.probationEndsOn) await db.employee.update({ where: { id }, data: { probationEndsOn: addMonths(e.dateOfJoining, 6) } });
    if (code === 'NV-024') {
      await db.employee.update({ where: { id }, data: { exitDate: d('2026-12-31'), exitReason: 'Resigned — relocating to Bengaluru' } });
      if (!(await db.employeeStatusChange.count({ where: { employeeId: id } }))) {
        await db.employeeStatusChange.create({ data: { employeeId: id, fromStatus: 'ACTIVE', toStatus: 'NOTICE_PERIOD', effectiveDate: d('2026-11-25'), reason: 'Resigned — relocating to Bengaluru' } });
      }
    }
  }

  for (const l of sampleLifecycle) {
    const kind = l.kind === 'Onboarding' ? 'ONBOARDING' as const : 'OFFBOARDING' as const;
    const employeeId = l.kind === 'Offboarding' ? ids.get('NV-024') ?? null : null;
    if (await db.lifecycleChecklist.findFirst({ where: { personName: l.name, kind } })) continue;
    // Use the sample's own task list (with its progress) for the demo checklists.
    await db.lifecycleChecklist.create({
      data: {
        kind, employeeId, personName: l.name, title: l.post, keyDate: d(l.date), templateId: templateIds.get(kind)!,
        tasks: { create: l.tasks.map((t, i) => ({ sortOrder: i, label: t.label, owner: t.owner, done: t.done, doneAt: t.done ? d('2026-11-20') : null })) },
      },
    });
  }

  let assigned = 0;
  for (const a of sampleAssets) {
    const holderId = a.holder ? ids.get(a.holder) ?? null : null;
    const status = !holderId ? 'IN_STOCK' as const : a.condition === 'Return due' ? 'RETURN_DUE' as const : 'ALLOCATED' as const;
    const asset = await db.asset.upsert({
      where: { tag: a.tag },
      create: { tag: a.tag, type: a.type, model: a.model, status, condition: a.condition === 'Return due' || a.condition === 'In stock' ? 'Good' : a.condition },
      update: {},
    });
    if (holderId && !(await db.assetAssignment.count({ where: { assetId: asset.id } }))) {
      await db.assetAssignment.create({ data: { assetId: asset.id, employeeId: holderId, assignedOn: d(a.issued) } });
      assigned++;
    }
  }
  console.log(`✓ Workforce: ${TEMPLATES.length} checklist templates, ${sampleLifecycle.length} checklists, ${sampleAssets.length} assets (${assigned} new assignments), probation/exit dates`);
}
