import 'server-only';
import { COMPANY } from '../../../constants/company';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { addDays, istDate, isoDay, nextBirthday } from '../../lib/dates';
import { audit } from '../audit.service';

export type CompanyProfileInput = {
  legalName: string; shortName: string; addressLine1: string; addressLine2?: string | null; city: string; state: string; postalCode: string;
  pan?: string | null; tan?: string | null; pfEstablishment?: string | null; esiEmployerCode?: string | null; financialYearStart: number;
};

const blank = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

/** The employer as printed on documents; falls back to the built-in defaults until Admin saves a profile. */
async function profileRow() {
  return db.companyProfile.findUnique({ where: { id: 1 } });
}

export const companyService = {
  async profile() {
    const p = await profileRow();
    if (!p) {
      return { saved: false, legalName: COMPANY.legalName, shortName: 'NevonAI', addressLine1: COMPANY.addressLines[0], addressLine2: null, city: 'Bengaluru', state: 'Karnataka', postalCode: '560103', pan: null, tan: null, pfEstablishment: COMPANY.pfEstablishment, esiEmployerCode: null, financialYearStart: 4, updatedAt: null };
    }
    return { saved: true, ...p, id: undefined, updatedAt: p.updatedAt.toISOString() };
  },

  /** Name, address lines and PF code for payslips and statements. */
  async letterhead() {
    const p = await profileRow();
    if (!p) return { name: COMPANY.legalName, addressLines: [...COMPANY.addressLines], pfEstablishment: COMPANY.pfEstablishment as string | null };
    const cityLine = `${p.city}, ${p.state} ${p.postalCode}`;
    return { name: p.legalName, addressLines: [p.addressLine1, p.addressLine2, cityLine].filter((l): l is string => Boolean(l)), pfEstablishment: p.pfEstablishment };
  },

  async saveProfile(auth: AuthContext, input: CompanyProfileInput, request: Request) {
    const data = {
      legalName: input.legalName.trim(), shortName: input.shortName.trim(), addressLine1: input.addressLine1.trim(), addressLine2: blank(input.addressLine2),
      city: input.city.trim(), state: input.state.trim(), postalCode: input.postalCode.trim(),
      pan: blank(input.pan)?.toUpperCase() ?? null, tan: blank(input.tan)?.toUpperCase() ?? null,
      pfEstablishment: blank(input.pfEstablishment)?.toUpperCase() ?? null, esiEmployerCode: blank(input.esiEmployerCode),
      financialYearStart: input.financialYearStart,
    };
    const before = await profileRow();
    await db.companyProfile.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    const changed = Object.keys(data).filter(k => !before || String(before[k as keyof typeof data] ?? '') !== String(data[k as keyof typeof data] ?? ''));
    await audit({ auth, request, action: before ? 'UPDATED' : 'CREATED', entity: 'company_profile', entityId: '1', detail: { fields: changed } });
    return companyService.profile();
  },

  /** Colleague directory: non-sensitive fields only, everyone still employed. */
  async directory(query: { search?: string; department?: string; location?: string; page: number }) {
    const pageSize = 24;
    const term = query.search?.trim();
    const where: Prisma.EmployeeWhereInput = {
      AND: [
        { status: { not: 'EXITED' } },
        query.location ? { location: query.location } : {},
        query.department ? { OR: [{ departmentId: query.department }, { department: { parentId: query.department } }] } : {},
        term ? { OR: [
          { firstName: { contains: term, mode: 'insensitive' } }, { lastName: { contains: term, mode: 'insensitive' } }, { code: { equals: term, mode: 'insensitive' } },
          { workEmail: { contains: term, mode: 'insensitive' } }, { designation: { title: { contains: term, mode: 'insensitive' } } },
          { department: { name: { contains: term, mode: 'insensitive' } } },
        ] } : {},
      ],
    };
    const [rows, total, departments, locations] = await Promise.all([
      db.employee.findMany({
        where, orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }], skip: (query.page - 1) * pageSize, take: pageSize,
        select: { id: true, code: true, firstName: true, lastName: true, workEmail: true, location: true, designation: { select: { title: true } }, department: { select: { name: true, parent: { select: { name: true } } } }, manager: { select: { firstName: true, lastName: true } } },
      }),
      db.employee.count({ where }),
      db.department.findMany({ where: { parentId: null, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      companyService.locations(),
    ]);
    return {
      data: rows.map(e => ({
        id: e.id, code: e.code, name: `${e.firstName} ${e.lastName}`, designation: e.designation.title, workEmail: e.workEmail, location: e.location,
        department: e.department.parent?.name ?? e.department.name, subDepartment: e.department.parent ? e.department.name : null,
        manager: e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : null,
      })),
      total, page: query.page, pageSize, filters: { departments, locations },
    };
  },

  /** Office locations in use, for holiday lists and filters. */
  async locations() {
    const rows = await db.employee.findMany({ where: { status: { not: 'EXITED' }, location: { not: null } }, distinct: ['location'], select: { location: true }, orderBy: { location: 'asc' } });
    return rows.map(r => r.location!);
  },

  /** Birthdays in the next `days` days (month and day only; the year of birth is never returned). Respects opt-outs. */
  async birthdays(days = 30, today = istDate()) {
    const people = await db.employee.findMany({
      where: { dateOfBirth: { not: null }, status: { not: 'EXITED' }, showBirthday: true },
      select: { id: true, firstName: true, lastName: true, dateOfBirth: true, designation: { select: { title: true } }, department: { select: { name: true, parent: { select: { name: true } } } } },
    });
    const until = addDays(today, days);
    return people.map(p => {
      const next = nextBirthday(isoDay(p.dateOfBirth!), today);
      return { id: p.id, name: `${p.firstName} ${p.lastName}`, designation: p.designation.title, department: p.department.parent?.name ?? p.department.name, date: next, today: next === today };
    }).filter(b => b.date <= until).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  },

  async setBirthdayVisibility(auth: AuthContext, employeeId: string, show: boolean, request: Request) {
    await db.employee.update({ where: { id: employeeId }, data: { showBirthday: show } });
    await audit({ auth, request, action: 'UPDATED', entity: 'preferences', entityId: employeeId, detail: { showBirthday: show } });
    return { showBirthday: show };
  },
};
