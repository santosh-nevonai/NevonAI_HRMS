/**
 * Minimal single-page PDF writer (A4, standard Helvetica fonts, PNG images) for payslips and statements, with no dependencies.
 * Decision #6 in documents/API_Phases_and_Status.md will choose a full HTML-to-PDF renderer later;
 * swap this out behind the same functions when it does.
 */
import { deflateSync } from 'node:zlib';
import type { DecodedPng } from './png';

export type PdfFont = 'regular' | 'bold' | 'italic';
export type PdfOp =
  | { kind: 'text'; x: number; y: number; text: string; size?: number; font?: PdfFont; align?: 'left' | 'right'; gray?: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; width?: number; gray?: number }
  /** An image filling the box (x, y, width, height), optionally rotated about its centre and drawn translucent. */
  | { kind: 'image'; image: DecodedPng; x: number; y: number; width: number; height: number; rotate?: number; opacity?: number };

export const PAGE_W = 595;
export const PAGE_H = 842;
const MARGIN = 50;
const FONT_KEY: Record<PdfFont, string> = { regular: 'F1', bold: 'F2', italic: 'F3' };

// Helvetica and Helvetica-Bold advance widths (per 1000 em) for ASCII 32–126, from the standard AFM metrics.
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

/** PDF strings: keep to Latin-1 (₹ becomes "Rs."), then escape backslash and parentheses. */
function latin(text: string) {
  return text.replace(/₹\s?/g, 'Rs. ').replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/·/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}
const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Width of `text` in points, for right alignment and wrapping. */
export function textWidth(text: string, size: number, font: PdfFont = 'regular') {
  const table = font === 'bold' ? BOLD : REGULAR;
  let units = 0;
  for (const ch of latin(text)) {
    const code = ch.charCodeAt(0);
    units += code >= 32 && code <= 126 ? table[code - 32] : 556;
  }
  return (units * size) / 1000;
}

/** Splits text into lines no wider than `width` points. */
export function wrapText(text: string, width: number, size: number, font: PdfFont = 'regular') {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, font) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Renders absolutely positioned text and rules onto one A4 page (origin bottom-left, in points). */
export function renderPdfPage(ops: PdfOp[]): Buffer {
  const out: string[] = [];
  const images: DecodedPng[] = [];
  const opacities: number[] = [];
  for (const op of ops) {
    if (op.kind === 'image') {
      let im = images.indexOf(op.image);
      if (im < 0) im = images.push(op.image) - 1;
      let gs = opacities.indexOf(op.opacity ?? 1);
      if (gs < 0) gs = opacities.push(op.opacity ?? 1) - 1;
      // Map the unit square onto the box, rotated about its centre.
      const t = ((op.rotate ?? 0) * Math.PI) / 180;
      const [a, b, c, d] = [op.width * Math.cos(t), op.width * Math.sin(t), -op.height * Math.sin(t), op.height * Math.cos(t)];
      const e = op.x + op.width / 2 - (a + c) / 2;
      const f = op.y + op.height / 2 - (b + d) / 2;
      out.push(`q /GS${gs} gs ${[a, b, c, d, e, f].map(n => n.toFixed(3)).join(' ')} cm /Im${im} Do Q`);
      continue;
    }
    if (op.kind === 'line') {
      out.push(`${(op.gray ?? 0).toFixed(2)} G ${(op.width ?? 0.5).toFixed(2)} w ${op.x1.toFixed(1)} ${op.y1.toFixed(1)} m ${op.x2.toFixed(1)} ${op.y2.toFixed(1)} l S`);
      continue;
    }
    const size = op.size ?? 10;
    const font = op.font ?? 'regular';
    const x = op.align === 'right' ? op.x - textWidth(op.text, size, font) : op.x;
    out.push(`${(op.gray ?? 0).toFixed(2)} g BT /${FONT_KEY[font]} ${size} Tf ${x.toFixed(1)} ${op.y.toFixed(1)} Td (${escape(latin(op.text))}) Tj ET`);
  }
  const stream = out.join('\n');
  // Objects 1–7 are fixed; each image (and its alpha soft mask) follows from object 8.
  const extra: string[] = [];
  const binaryStream = (dict: string, data: Buffer) => `<< ${dict} /Filter /FlateDecode /Length ${data.length} >>\nstream\n${data.toString('latin1')}\nendstream`;
  const xobjects = images.map((img, i) => {
    let smask = '';
    if (img.alpha) {
      extra.push(binaryStream(`/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8`, deflateSync(img.alpha)));
      smask = ` /SMask ${7 + extra.length} 0 R`;
    }
    extra.push(binaryStream(`/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8${smask}`, deflateSync(img.rgb)));
    return `/Im${i} ${7 + extra.length} 0 R`;
  });
  const states = opacities.map((o, i) => `/GS${i} << /ca ${o} /CA ${o} >>`);
  const resources = `/Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >>${xobjects.length ? ` /XObject << ${xobjects.join(' ')} >>` : ''}${states.length ? ` /ExtGState << ${states.join(' ')} >>` : ''}`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << ${resources} >> /Contents 7 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    ...extra,
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((obj, i) => { offsets.push(Buffer.byteLength(body, 'latin1')); body += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** Simple flowing layout: each row is a set of fragments on one baseline (e.g. a label left, an amount right). */
export type PdfLine = { text: string; x?: number; size?: number; bold?: boolean; align?: 'left' | 'right'; gapBefore?: number };
export function renderPdf(rows: PdfLine[][]): Buffer {
  let y = PAGE_H - MARGIN;
  const ops: PdfOp[] = [];
  for (const row of rows) {
    const size = Math.max(...row.map(f => f.size ?? 10));
    y -= (row[0]?.gapBefore ?? 0) + size * 1.45;
    if (y < MARGIN) break;
    for (const f of row) ops.push({ kind: 'text', text: f.text, size: f.size, font: f.bold ? 'bold' : 'regular', align: f.align, x: f.align === 'right' ? (f.x ?? PAGE_W - MARGIN) : f.x ?? MARGIN, y });
  }
  return renderPdfPage(ops);
}
