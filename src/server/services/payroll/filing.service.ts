import 'server-only';
import type { AuthContext } from '../../auth/permissions';
import { db } from '../../db/client';
import { conflict, forbidden, notFound, unprocessable } from '../../http';
import { dateOnly, istDate, isoDay } from '../../lib/dates';
import { audit } from '../audit.service';
import { num, rulesFor, seesPay } from './common';

type Components = { pfEmployee: number; pfEmployer: number; esiEmployee: number; esiEmployer: number; pt: number; tds: number; ptState: string | null; payableDays: number; annualCtc: number };
type Lines = { earnings: { label: string; amount: number }[] };

export const filingService = {
  async list(period?: string) {
    const rows = await db.statutoryFiling.findMany({ where: period ? { period } : {}, orderBy: [{ dueDate: 'desc' }, { code: 'asc' }], take: 120 });
    const today = istDate();
    return rows.map(f => ({
      id: f.id, code: f.code, name: f.name, period: f.period, dueDate: isoDay(f.dueDate), amount: num(f.amount), employees: f.employees,
      status: f.status === 'FILED' ? 'FILED' : isoDay(f.dueDate) < today ? 'OVERDUE' : 'READY', challanRef: f.challanRef, filedOn: f.filedOn ? isoDay(f.filedOn) : null, filedBy: f.filedBy, hasFile: Boolean(f.runId),
    }));
  },

  /** The return file for a filing, built from the run's register. PF gives an ECR-style text file; others a CSV. */
  async file(auth: AuthContext, id: string, request: Request) {
    if (!seesPay(auth)) throw forbidden('Return files list each employee’s pay, which your role can’t see.');
    const f = await db.statutoryFiling.findUnique({ where: { id } });
    if (!f) throw notFound('Filing');
    if (!f.runId) throw conflict('This filing has no payroll run attached, so there’s no file to generate.');
    const { rules } = await rulesFor(f.period);
    const lines = await db.payrollRunLine.findMany({ where: { runId: f.runId }, orderBy: { employee: { code: 'asc' } }, include: { employee: { select: { code: true, firstName: true, lastName: true, uan: true, esiNumber: true, pan: true } } } });
    const name = (l: (typeof lines)[number]) => `${l.employee.firstName} ${l.employee.lastName}`.toUpperCase();
    let body: string;
    let filename: string;
    if (f.code === 'PF') {
      // ECR layout: UAN#~#NAME#~#GROSS#~#EPF WAGES#~#EPS WAGES#~#EDLI WAGES#~#EE SHARE#~#EPS#~#ER DIFF#~#NCP DAYS#~#REFUND
      const rowsOut = lines.map(l => {
        const c = l.components as Components;
        const basic = (l.lines as Lines).earnings.find(e => e.label === 'Basic')?.amount ?? 0;
        const epfWages = rules.pf.capAtCeiling ? Math.min(basic, rules.pf.wageCeiling) : basic;
        const epsWages = Math.min(basic, 15000);
        const eps = Math.round(epsWages * 0.0833);
        return [l.employee.uan ?? 'UAN-MISSING', name(l), Math.round(num(l.gross)), Math.round(epfWages), epsWages, epsWages, c.pfEmployee, eps, Math.max(0, c.pfEmployer - eps), Math.round(num(l.unpaidDays)), 0].join('#~#');
      });
      body = rowsOut.join('\n') + '\n';
      filename = `PF-ECR-${f.period}.txt`;
    } else {
      const pick = (c: Components) => (f.code === 'TDS' ? [c.tds] : f.code === 'ESI' ? [c.esiEmployee, c.esiEmployer] : [c.pt]);
      const rel = lines.filter(l => {
        const c = l.components as Components;
        return f.code === 'TDS' ? c.tds > 0 : f.code === 'ESI' ? c.esiEmployee > 0 : f.code.startsWith('PT-') ? `PT-${c.ptState}`.slice(0, 20) === f.code && c.pt > 0 : false;
      });
      const head = f.code === 'TDS' ? 'Employee code,Name,PAN,Gross,TDS' : f.code === 'ESI' ? 'Employee code,Name,ESI number,Gross,Employee share,Employer share' : 'Employee code,Name,Gross,Professional tax';
      const id2 = (l: (typeof lines)[number]) => (f.code === 'TDS' ? [l.employee.pan ?? 'PAN-MISSING'] : f.code === 'ESI' ? [l.employee.esiNumber ?? 'ESI-MISSING'] : []);
      body = [head, ...rel.map(l => [l.employee.code, name(l), ...id2(l), num(l.gross).toFixed(2), ...pick(l.components as Components)].join(','))].join('\r\n') + '\r\n';
      filename = `${f.code}-${f.period}.csv`;
    }
    await audit({ auth, request, action: 'DOWNLOADED', entity: 'statutory_file', entityId: `${f.code} ${f.period}` });
    return { filename, body, contentType: f.code === 'PF' ? 'text/plain; charset=utf-8' : 'text/csv; charset=utf-8' };
  },

  async markFiled(auth: AuthContext, id: string, input: { challanRef: string; filedOn: string }, request: Request) {
    if (input.filedOn > istDate()) throw unprocessable('The filing date can’t be in the future.');
    const f = await db.statutoryFiling.findUnique({ where: { id } });
    if (!f) throw notFound('Filing');
    if (input.filedOn < `${f.period}-01`) throw unprocessable('The filing date can’t be before the period it covers.');
    const done = await db.statutoryFiling.updateMany({ where: { id, status: 'READY' }, data: { status: 'FILED', challanRef: input.challanRef.trim(), filedOn: dateOnly(input.filedOn), filedBy: auth.name } });
    if (!done.count) throw conflict('This filing is already marked as filed.');
    await audit({ auth, request, action: 'FILED', entity: 'statutory_filing', entityId: `${f.code} ${f.period}`, detail: { challanRef: input.challanRef } });
    return (await filingService.list(f.period)).find(x => x.id === id)!;
  },
};
