import 'server-only';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { decodePng } from './png';
import type { DecodedPng } from './png';
import type { PayslipDocument } from '../../lib/payslip';
import { payslipAmount as amt } from '../../lib/payslip';
import type { PdfOp } from './simple-pdf';
import { renderPdfPage, textWidth, wrapText } from './simple-pdf';

const L = 40;
const R = 555;
const MUTED = 0.45;
const RULE = 0.78;

/** The NevonAI logo in one brand tint (public/images/nevon-watermark.png), decoded once. */
let watermark: DecodedPng | null | undefined;
function watermarkImage() {
  if (watermark === undefined) {
    try {
      watermark = decodePng(readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'images', 'nevon-watermark.png')));
    } catch {
      watermark = null; // a missing logo shouldn't stop the payslip
    }
  }
  return watermark;
}

/** A4 payslip: header, employee grid, salary days, earnings beside contributions and deductions, then net pay. */
export function renderPayslipPdf(doc: PayslipDocument, opts: { provisional?: boolean } = {}): Buffer {
  const ops: PdfOp[] = [];
  const text = (x: number, y: number, t: string, o: Partial<Extract<PdfOp, { kind: 'text' }>> = {}) => ops.push({ kind: 'text', x, y, text: t, ...o });
  const rule = (y: number, x1 = L, x2 = R, dark = false) => ops.push({ kind: 'line', x1, y1: y, x2, y2: y, width: dark ? 0.9 : 0.5, gray: dark ? 0.15 : RULE });

  // Logo watermark, drawn first so everything prints over it.
  const logo = watermarkImage();
  if (logo) {
    const width = 440;
    const height = (width * logo.height) / logo.width;
    ops.push({ kind: 'image', image: logo, x: (595 - width) / 2, y: 470 - height / 2, width, height, rotate: 30, opacity: 0.07 });
  }

  // Title and employer
  let y = 790;
  const title = opts.provisional ? 'PROVISIONAL PAYSLIP' : 'PAYSLIP';
  text(L, y, title, { size: 18, font: 'bold' });
  text(L + textWidth(title, 18, 'bold') + 6, y, doc.periodLabel.toUpperCase(), { size: 18, gray: 0.25 });
  y -= 24; text(L, y, doc.company.name.toUpperCase(), { size: 9 });
  for (const line of doc.company.addressLines) { y -= 12; text(L, y, line.toUpperCase(), { size: 7.5 }); }

  // Employee details: four columns
  y -= 30; text(L, y, doc.employee.name.toUpperCase(), { size: 10, font: 'bold' });
  y -= 8; rule(y, L, R, true);
  const colW = (R - L) / 4;
  for (let i = 0; i < doc.employee.fields.length; i += 4) {
    y -= 14;
    doc.employee.fields.slice(i, i + 4).forEach((f, c) => {
      const x = L + c * colW;
      text(x, y, f.label, { size: 7.5, gray: MUTED });
      text(x, y - 12, fit(f.value, colW - 8, 9.5), { size: 9.5 });
    });
    y -= 20; rule(y);
  }

  // Salary days
  y -= 30; text(L, y, 'SALARY DETAILS', { size: 9.5 });
  y -= 7; rule(y, L, R, true);
  y -= 14;
  const days: [string, string][] = [['ACTUAL PAYABLE DAYS', doc.days.actualPayable.toFixed(1)], ['TOTAL WORKING DAYS', doc.days.working.toFixed(1)], ['LOSS OF PAY DAYS', doc.days.lop.toFixed(1)], ['DAYS PAYABLE', String(doc.days.payable)]];
  days.forEach(([label, value], c) => { text(L + c * colW, y, label, { size: 7.5, gray: MUTED }); text(L + c * colW, y - 12, value, { size: 9.5 }); });
  y -= 22; rule(y);

  // Earnings (left) beside contributions and deductions (right)
  const MID = 318;
  const top = y - 18;
  const ROW = 15;
  let ly = top;
  text(L, ly, 'EARNINGS', { size: 9.5, font: 'bold' });
  text(232, ly, 'Amount', { size: 9.5, font: 'bold', align: 'right' });
  text(MID - 6, ly, 'Gross', { size: 9.5, font: 'bold', align: 'right' });
  for (const e of doc.earnings) {
    ly -= ROW;
    text(L, ly, fit(e.label, 120, 9), { size: 9 });
    text(232, ly, amt(e.full), { size: 9, align: 'right' });
    text(MID - 6, ly, amt(e.amount), { size: 9, align: 'right' });
  }
  ly -= ROW;
  text(L, ly, 'Total Earnings (A)', { size: 9, font: 'bold' });
  text(232, ly, amt(doc.totals.earningsFull), { size: 9, font: 'bold', align: 'right' });
  text(MID - 6, ly, amt(doc.totals.earnings), { size: 9, font: 'bold', align: 'right' });

  const RX = MID + 6;
  let ry = top;
  const section = (heading: string, lines: { label: string; amount: number }[], totalLabel: string, total: number) => {
    text(RX, ry, heading, { size: 9.5, font: 'bold' });
    for (const l of lines) { ry -= ROW; text(RX, ry, fit(l.label, R - RX - 75, 9), { size: 9 }); text(R, ry, amt(l.amount), { size: 9, align: 'right' }); }
    ry -= ROW; text(RX, ry, totalLabel, { size: 9, font: 'bold' }); text(R, ry, amt(total), { size: 9, font: 'bold', align: 'right' });
  };
  section('CONTRIBUTIONS', doc.contributions, 'Total Contributions (B)', doc.totals.contributions);
  ry -= ROW + 6;
  section('TAXES & DEDUCTIONS', doc.deductions, 'Total Deductions (C)', doc.totals.deductions);

  const bottom = Math.min(ly, ry) - 12;
  ops.push({ kind: 'line', x1: MID, y1: top + 14, x2: MID, y2: bottom, width: 0.5, gray: RULE });
  rule(bottom, L, R, true);

  // Net pay
  y = bottom - 22;
  const VX = 236;
  text(L, y, 'Net Salary Payable ( A - B - C )', { size: 9.5 });
  text(VX, y, amt(doc.totals.net), { size: 9.5, font: 'bold' });
  y -= 16; text(L, y, 'Net Salary in words', { size: 9.5 });
  for (const [i, line] of wrapText(doc.netInWords, R - VX, 9.5, 'bold').entries()) text(VX, y - i * 13, line, { size: 9.5, font: 'bold' });
  y -= 13 * Math.max(1, wrapText(doc.netInWords, R - VX, 9.5, 'bold').length) + 6;
  if (doc.employerContributions.length) {
    text(L, y, `Employer contributions (paid by the company, not deducted): ${doc.employerContributions.map(c => `${c.label} ${amt(c.amount)}`).join(', ')}`, { size: 8, gray: MUTED });
    y -= 14;
  }
  text(L, y, '**Note : All amounts displayed in this payslip are in INR', { size: 8.5, font: 'italic' });
  y -= 10; rule(y, L, R, true);
  text(L, y - 16, 'This is a system-generated payslip and does not need a signature.', { size: 7.5, gray: MUTED });
  return renderPdfPage(ops);
}

/** Trims text with an ellipsis so it stays inside its column. */
function fit(value: string, width: number, size: number) {
  if (textWidth(value, size) <= width) return value;
  let s = value;
  while (s.length > 1 && textWidth(`${s}...`, size) > width) s = s.slice(0, -1);
  return `${s.trimEnd()}...`;
}
